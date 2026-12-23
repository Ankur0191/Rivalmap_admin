import { Alert, Button, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";

export const metadata = { title: "Audit log" };

export default async function AuditPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  await requirePlatformAdmin();
  const params = await searchParams;
  const q = typeof params.q==="string" ? params.q.trim().slice(0,100) : "";
  const days = ["1","7","30"].find(d=>params.days===d) || "";
  const page = Math.min(100000,Math.max(1,Math.floor(Number(params.page)||1)));
  const size = 25;
  const href = (n:number)=>"/audit?"+new URLSearchParams({q,days,page:String(n)});
  let query = createControlPlaneAdminClient().from("admin_audit_events")
    .select("id,action,actor_user_id,target_type,target_id,summary,created_at",{count:"exact"});
  if(days) query=query.gte("created_at",new Date(Date.now()-Number(days)*86400000).toISOString());
  if(q) query=query.ilike("action","%"+q+"%");
  const {data,error,count} = await query.order("created_at",{ascending:false}).order("id")
    .range((page-1)*size,page*size-1);
  return <Stack>
    <div className="heading"><div><h1>Audit log</h1><p>Administrative actions, newest first. All times in IST.</p></div>
      {!error && <strong>{count?.toLocaleString("en-IN")} events</strong>}
    </div>
    <form className="panel filters" method="get">
      <label>Action<input type="search" name="q" placeholder="Search actions, e.g. analytics.read" defaultValue={q} maxLength={100}/></label>
      <label>Period<select name="days" defaultValue={days}>
        <option value="">All time</option><option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
      </select></label>
      <Button type="submit" variant="contained">Apply</Button><Button href="/audit">Reset</Button>
    </form>
    {error ? <Alert severity="warning">Could not load the audit log. Refresh to retry.</Alert> :
      !data?.length ? <Alert severity="info" action={<Button href="/audit">Show all</Button>}>No events on this page.</Alert> :
      <div className="panel">
        <TableContainer><Table sx={{minWidth:700}}>
          <TableHead><TableRow>{["Time · IST","Action","Summary","Details"].map(h=><TableCell key={h}>{h}</TableCell>)}</TableRow></TableHead>
          <TableBody>{data.map(e=><TableRow key={e.id}>
            <TableCell>{new Date(e.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"medium"})}</TableCell>
            <TableCell><a href={"/audit?"+new URLSearchParams({q:e.action,days})}>{e.action}</a></TableCell>
            <TableCell sx={{overflowWrap:"anywhere"}}>{e.summary || "—"}</TableCell>
            <TableCell><details><summary style={{cursor:"pointer"}}>{e.target_type || "Event IDs"}</summary>
              <div>Actor · {e.actor_user_id || "System"}</div><div>Target · {e.target_id || "—"}</div><div>Event · {e.id}</div>
            </details></TableCell>
          </TableRow>)}</TableBody>
        </Table></TableContainer>
        <div className="entry line"><Button href={href(page-1)} disabled={page===1}>Newer</Button>
          Page {page} of {Math.ceil((count||0)/size)}<Button href={href(page+1)} disabled={page*size>=(count||0)}>Older</Button>
        </div>
      </div>}
  </Stack>;
}
