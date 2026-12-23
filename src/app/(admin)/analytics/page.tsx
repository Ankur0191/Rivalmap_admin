import { GroupsRounded, ScheduleRounded, DevicesRounded, TouchAppRounded } from "@mui/icons-material";
import { Metrics } from "@/components/ui/metrics";
import { Alert, Box, Button, CardContent, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { loadActivity } from "@/lib/data/activity";
import { duration, funnel, summarize } from "@/lib/data/engagement";

export const metadata = { title: "Product Analytics" };
export const dynamic = "force-dynamic";

type Query = Record<string,string | string[] | undefined>;
const stamp = (s: string) => s ? new Date(s).toLocaleString("en-IN", { timeZone:"Asia/Kolkata", dateStyle:"medium",timeStyle:"short" }) : "—";
function Filter({name,label,options,value}:{name:string;label:string;options:string[][];value:string}) {
  return <label>{label}
    <select name={name} defaultValue={value}>{options.map(([id,title])=><option value={id} key={id}>{title}</option>)}</select>
  </label>;
}
function GridTable({head,children}:{head:string[];children:React.ReactNode}) {
  return <TableContainer><Table size="small"><TableHead><TableRow>{head.map(h=><TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead><TableBody>{children}</TableBody></Table></TableContainer>;
}

export default async function Analytics({searchParams}:{searchParams:Promise<Query>}) {
  const query = await searchParams;
  const get = (k:string) => typeof query[k] === "string" ? query[k] : "";
  const {workspace,workspaces,members,visits,error,warning,days} = await loadActivity(get("workspace"),get("days"));
  const selected = members.find(m=>m.id===get("member"));
  const screens = [...new Set(visits.map(v=>v.screen))].sort();
  const screen = screens.includes(get("screen")) ? get("screen") : "";
  const cohort = visits.filter(v=>!selected || selected.id===v.member_id);
  const filtered = cohort.filter(v=>!screen || v.screen===screen);
  const totals = summarize(filtered);
  const rows = members.filter(m=>!selected || m.id===selected.id).map(m=>({
    ...m, ...summarize(filtered.filter(v=>v.member_id===m.id))
  })).sort((a,b)=>b.ms-a.ms);
  const page = Math.min(Math.max(0, Math.floor(Number(get("page"))||0)),Math.max(0,Math.ceil(filtered.length/25)-1));
  const names = new Map(members.map(m=>[m.id,m.name]));
  const steps = ["Briefing","Competitors","Competitors detail"];
  const counts = funnel(cohort,steps);
  const views = ["Members","Screens","Visit history","Journey"];
  const view = views.find(v=>v===get("view")) || (selected ? "Screens" : "Members");
  function link(next:string, member=selected?.id||"", target=screen, index=0) {
    return "/analytics?"+new URLSearchParams({workspace,days:String(days),member,screen:target,view:next,page:String(index)});
  }
  return <Stack>
    <div className="heading">
      <div><h1>Member activity</h1><p>TIC RivalMap · Shared usage only · Times in IST</p></div>
      <details className="panel disclosure">
        <summary>How time is counted</summary>
        <div className="entry" style={{maxWidth:480}}>Time pauses when the tab loses focus, is hidden or receives no input for 60 seconds.
          Scroll bursts count once. Actions may not lead to completed tasks. Network loss can omit visits and devices may overlap.</div>
      </details>
    </div>
    <form method="get" className="panel filters">
      <input type="hidden" name="view" value={view}/>
      <Filter name="workspace" label="Workspace" value={workspace} options={workspaces.map(w=>[w.id,w.label])}/>
      <Filter name="days" label="Period" value={String(days)} options={[["1","Last 24 hours"],["7","Last 7 days"],["30","Last 30 days"]]}/>
      <Filter name="member" label="Member" value={selected?.id||""} options={[["","All members"],...members.map(m=>[m.id,m.name+" · "+m.role])]}/>
      <Filter name="screen" label="Screen" value={screen} options={[["","All screens"],...screens.map(s=>[s,s])]}/>
      <Button type="submit" variant="contained">Apply & refresh</Button><Button href="/analytics">Reset</Button>
    </form>
    {error ? <Alert severity="warning">{error}</Alert> : <>
      {warning && <Alert severity="warning">{warning}</Alert>}
      {(selected || screen) && <div className="actions">
        {selected && <a className="jump" href={link("Members","")}>← All members</a>}
        {selected && <strong>{selected.name}</strong>}
        {screen && <a className="jump" href={link("Screens",selected?.id,"")}>{screen} ×</a>}
      </div>}
      <Metrics items={[
        {label:"Members seen",value:new Set(filtered.map(v=>v.member_id)).size,icon:<GroupsRounded fontSize="small"/>},
        {label:"Active time",value:duration(totals.ms),icon:<ScheduleRounded fontSize="small"/>},
        {label:"Screen visits",value:totals.visits,icon:<DevicesRounded fontSize="small"/>},
        {label:"Interactions",value:totals.interactions,icon:<TouchAppRounded fontSize="small"/>}
      ]}/>
      {!filtered.length && <Alert severity="info">No shared visits for these filters. Missing data does not indicate inactivity. Try a wider period or clear the filters.</Alert>}
      <section className="panel">
        <nav aria-label="Activity reports" className="reports">
          {views.map(v=><a aria-current={view===v ? "page" : undefined} key={v} href={link(v)}>{v}</a>)}
        </nav>
        {view==="Members" && <>
          <div className="entry sub">Select a member to compare time and actions across screens. A dash means no shared visits.</div>
          <GridTable head={["Member","Role","Active time","Visits","Interactions","Top screen","Last seen · IST"]}>
            {rows.map(r=><TableRow key={r.id}>
              <TableCell><a href={link("Screens",r.id,"")}>{r.name}</a></TableCell><TableCell>{r.role}</TableCell>
              <TableCell>{r.visits ? duration(r.ms) : "—"}
                {r.visits>0 && <div className="track"><i style={{width:100*r.ms/(rows[0]?.ms||1)+"%"}}/></div>}
              </TableCell>
              <TableCell>{r.visits ? <a href={link("Visit history",r.id)}>{r.visits}</a> : "—"}</TableCell>
              <TableCell>{r.visits ? r.interactions : "—"}</TableCell>
              <TableCell>{r.screens[0]?.[0]||"—"}</TableCell><TableCell>{stamp(r.last)}</TableCell>
            </TableRow>)}
          </GridTable>
        </>}
        {view==="Screens" && <>
          <div className="entry sub">Select a screen to inspect visits and interactions.</div>
          <GridTable head={["Screen","Active time","Time share","Visits","Actions by type"]}>
            {totals.screens.map(([title,ms])=>{
              const group=summarize(filtered.filter(v=>v.screen===title));
              const share=totals.ms ? Math.round(ms*100/totals.ms) : 0;
              return <TableRow key={title}>
                <TableCell><a href={link("Visit history",selected?.id,title)}>{title}</a></TableCell>
                <TableCell>{duration(ms)}</TableCell>
                <TableCell>{share}%<div className="track"><i style={{width:share+"%"}}/></div></TableCell>
                <TableCell>{group.visits}</TableCell>
                <TableCell>{group.actions.map(([a,n])=>a+" × "+n).join(" · ")||"No actions"}</TableCell>
              </TableRow>;
            })}
          </GridTable>
        </>}
        {view==="Journey" && <CardContent>
          <Typography variant="h6">Competitor exploration</Typography>
          <Typography variant="body2" color="text.secondary">Sessions reaching each step in order across all screens for the selected members. The screen filter only affects the totals above. A reload starts a new session.</Typography>
          <Box className="tiles" sx={{mt:2}}>{steps.map((s,i)=><Box key={s} sx={{bgcolor:"#f4f7ff",p:2,borderRadius:1}}>
            <Typography variant="body2">{i+1}. {i === 2 ? "Competitor profile" : s}</Typography>
            <Typography variant="h5">{counts[i]}</Typography>
            <div className="track" style={{width:"100%"}}><i style={{width:100*counts[i]/(counts[0]||1)+"%"}}/></div>
          </Box>)}</Box>
        </CardContent>}
        {view==="Visit history" && <>
          <GridTable head={["Start · IST","Member","Session","Screen","Active time","Interactions"]}>
            {filtered.slice(page*25,page*25+25).map(v=><TableRow key={[v.member_id,v.session_id,v.visit_id,v.screen].join(":")}>
              <TableCell>{stamp(v.started_at)}</TableCell>
              <TableCell><a href={link("Screens",v.member_id,"")}>{names.get(v.member_id)}</a></TableCell>
              <TableCell>{v.session_id.slice(0,8)}</TableCell><TableCell>{v.screen}</TableCell>
              <TableCell>{duration(v.active_ms)}</TableCell><TableCell>{Object.entries(v.actions).map(([a,n])=>a+" × "+n).join(" · ")||"—"}</TableCell>
            </TableRow>)}
          </GridTable>
          {!!filtered.length && <div className="entry line">
            <Button disabled={!page} href={link(view,selected?.id,screen,page-1)}>Newer</Button>
            Page {page+1} of {Math.ceil(filtered.length/25)}
            <Button disabled={(page+1)*25>=filtered.length} href={link(view,selected?.id,screen,page+1)}>Older</Button>
          </div>}
        </>}
      </section>
    </>}
  </Stack>;
}
