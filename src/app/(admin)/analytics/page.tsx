import { cookies } from "next/headers";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { Alert, Box, Button, Card, CardContent, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import { loadActivity } from "@/lib/data/activity";
import { duration, funnel, summarize } from "@/lib/data/engagement";

export const metadata = { title: "Product Analytics" };
export const dynamic = "force-dynamic";

type Query = Record<string,string | string[] | undefined>;
const stamp = (s: string) => s ? new Date(s).toLocaleString("en-IN", { timeZone:"Asia/Kolkata", dateStyle:"medium",timeStyle:"short" }) : "—";
const input = { padding:"9px", border:"1px solid #bacbd9", borderRadius:8, maxWidth:"100%", background:"white", color:"#142b46", fontSize:14 };
function Filter({name,label,options,value}:{name:string;label:string;options:string[][];value:string}) {
  return <label style={{display:"grid",gap:5,fontSize:13,fontWeight:600,maxWidth:"100%"}}>{label}
    <select name={name} defaultValue={value} style={input}>{options.map(([id,title])=><option value={id} key={id}>{title}</option>)}</select>
  </label>;
}
function GridTable({head,children}:{head:string[];children:React.ReactNode}) {
  return <TableContainer><Table size="small"><TableHead><TableRow>{head.map(h=><TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead><TableBody>{children}</TableBody></Table></TableContainer>;
}

export default async function Analytics({searchParams}:{searchParams:Promise<Query>}) {
  const query = await searchParams;
  const get = (k:string) => typeof query[k] === "string" ? query[k] : "";
  const actor = await requireSuperAdmin();
  const period = Number(get("days") || (await cookies()).get("rm-period-"+actor.userId)?.value);
  const days = [1,7,30].includes(period) ? period : 7;
  const {workspace,workspaces,members,visits,error} = await loadActivity(get("workspace"),days);
  const selected = members.find(m=>m.id===get("member"));
  const screens = [...new Set(visits.map(v=>v.screen))].sort();
  const screen = screens.includes(get("screen")) ? get("screen") : "";
  const cohort = visits.filter(v=>!selected || selected.id===v.member_id);
  const filtered = cohort.filter(v=>!screen || v.screen===screen);
  const totals = summarize(filtered);
  const link = (member="",page=0) => "/analytics?"+new URLSearchParams({workspace,days:String(days),member,screen,page:String(page)});
  const rows = members.filter(m=>!selected || m.id===selected.id).map(m=>({
    ...m, ...summarize(filtered.filter(v=>v.member_id===m.id))
  })).sort((a,b)=>b.ms-a.ms);
  const page = Math.min(Math.max(0, Math.floor(Number(get("page"))||0)),Math.max(0,Math.ceil(filtered.length/25)-1));
  const names = new Map(members.map(m=>[m.id,m.name]));
  const steps = ["Briefing","Competitors","Competitors detail"];
  const counts = funnel(cohort,steps);
  return <Stack spacing={2.5}>
    <div><Typography variant="overline" color="primary">TIC RivalMap · Product analytics</Typography>
      <Typography variant="h4">Member activity</Typography>
      <Typography color="text.secondary">Focused time and interactions from members who share usage. Times shown in IST.</Typography>
    </div>
    <Card><CardContent>
      <form method="get" style={{display:"flex",gap:14,alignItems:"end",flexWrap:"wrap"}}>
        <Filter name="workspace" label="Workspace" value={workspace} options={workspaces.map(w=>[w.id,w.label])}/>
        <Filter name="days" label="Period" value={String(days)} options={[["1","Last 24 hours"],["7","Last 7 days"],["30","Last 30 days"]]}/>
        <Filter name="member" label="Member" value={selected?.id||""} options={[["","All members"],...members.map(m=>[m.id,m.name+" · "+m.role])]}/>
        <Filter name="screen" label="Screen" value={screen} options={[["","All screens"],...screens.map(s=>[s,s])]}/>
        <Button type="submit" variant="contained">Apply & refresh</Button><Button href="/analytics">Reset</Button>
      </form>
    </CardContent></Card>
    {error ? <Alert severity="warning">{error}</Alert> : <>
      {!filtered.length && <Alert severity="info">No shared visits in this selection. Collection begins after the demo is updated and a member allows sharing. Missing data does not indicate inactivity.</Alert>}
      <Box sx={{display:"grid",gap:2,gridTemplateColumns:{xs:"1fr 1fr",lg:"repeat(4,1fr)"}}}>
        {[["Members seen",new Set(filtered.map(v=>v.member_id)).size],["Active time",duration(totals.ms)],["Screen visits",totals.visits],["Interactions",totals.interactions]].map(([label,value])=>
          <Card key={label}><CardContent><Typography variant="body2" color="text.secondary">{label}</Typography><Typography variant="h5">{value}</Typography></CardContent></Card>)}
      </Box>
      <Card><CardContent>
        <Typography variant="h6">{selected ? selected.name : "Members by active time"}</Typography>
        {selected && <Button href={link()}>All members</Button>}
        <GridTable head={["Member","Role","Active time","Visits","Interactions","Top screen","Last seen · IST"]}>
          {rows.map(r=><TableRow key={r.id}>
            <TableCell><a href={link(r.id)}>{r.name}</a></TableCell><TableCell>{r.role}</TableCell>
            <TableCell>{r.visits ? duration(r.ms) : "—"}</TableCell><TableCell>{r.visits||"—"}</TableCell>
            <TableCell>{r.visits ? r.interactions : "—"}</TableCell><TableCell>{r.screens[0]?.[0]||"—"}</TableCell><TableCell>{stamp(r.last)}</TableCell>
          </TableRow>)}
        </GridTable>
      </CardContent></Card>
      {!!filtered.length && <>
        <Card><CardContent>
          <Typography variant="h6">Screen engagement · {selected?.name || "All members"}</Typography>
          <GridTable head={["Screen","Active time","Share","Visits","Actions by type"]}>
            {totals.screens.map(([title,ms])=>{
              const group=summarize(filtered.filter(v=>v.screen===title));
              const share=totals.ms ? Math.round(ms*100/totals.ms) : 0;
              return <TableRow key={title}><TableCell>{title}</TableCell><TableCell>{duration(ms)}</TableCell>
                <TableCell><progress max={100} value={share} style={{width:80}}/> {share}%</TableCell><TableCell>{group.visits}</TableCell>
                <TableCell>{group.actions.map(([a,n])=>a+" × "+n).join(" · ")||"No actions"}</TableCell></TableRow>;
            })}
          </GridTable>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="h6">Competitor exploration</Typography>
          <Typography variant="body2" color="text.secondary">Sessions reaching each step in order, across all screens for this member selection. A reload starts a new session.</Typography>
          <Stack direction="row" spacing={2} sx={{mt:2,flexWrap:"wrap"}}>{steps.map((s,i)=><Box key={s} sx={{flex:1,bgcolor:"#edf5fc",p:2,borderRadius:2}}>
            <Typography variant="body2">{i+1}. {s}</Typography><Typography variant="h5">{counts[i]}</Typography></Box>)}</Stack>
        </CardContent></Card>
        <Card><CardContent>
          <Typography variant="h6">Visit history · newest first</Typography>
          <GridTable head={["Start · IST","Member","Session","Screen","Active time","Interactions"]}>
            {filtered.slice(page*25,page*25+25).map(v=><TableRow key={[v.member_id,v.session_id,v.visit_id,v.screen].join(":")}>
              <TableCell>{stamp(v.started_at)}</TableCell><TableCell>{names.get(v.member_id)}</TableCell>
              <TableCell>{v.session_id.slice(0,8)}</TableCell><TableCell>{v.screen}</TableCell>
              <TableCell>{duration(v.active_ms)}</TableCell><TableCell>{Object.entries(v.actions).map(([a,n])=>a+" × "+n).join(" · ")||"—"}</TableCell>
            </TableRow>)}
          </GridTable>
          <Button disabled={!page} href={link(selected?.id,page-1)}>Newer</Button> {page+1} / {Math.ceil(filtered.length/25)} <Button disabled={(page+1)*25>=filtered.length} href={link(selected?.id,page+1)}>Older</Button>
        </CardContent></Card>
      </>}
      <Typography variant="body2" color="text.secondary">Time pauses on blur, hidden tabs or 60 seconds without input. Scroll bursts count once. Reports count observed actions, not confirmed outcomes. Network loss may omit activity and simultaneous devices can overlap.</Typography>
    </>}
  </Stack>;
}
