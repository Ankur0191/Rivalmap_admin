import { Alert, Button, Stack } from "@mui/material";
import { ApartmentRounded, StorageRounded, HistoryRounded, ShieldRounded } from "@mui/icons-material";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { getDashboardMetrics } from "@/lib/data/dashboard";
import { Metrics, Status } from "@/components/ui/metrics";

export const metadata = { title: "Overview" };

export default async function DashboardPage() {
  const actor = await requirePlatformAdmin();
  const elevated = actor.roles.includes("super_admin");
  const db = createControlPlaneAdminClient();
  const [metrics,projects,events] = await Promise.all([
    getDashboardMetrics(),
    db.from("platform_projects").select("id,display_name,region,connection_status")
      .eq("lifecycle_status","active").order("display_name"),
    db.from("admin_audit_events").select("id,action,summary,created_at")
      .order("created_at",{ascending:false}).limit(5),
  ]);
  const active = projects.data || [];
  const pending = active.filter(p=>p.connection_status!=="connected");
  const sorted = [...pending,...active.filter(p=>p.connection_status==="connected")];
  return <Stack>
    <div className="heading">
      <div><h1>Platform overview</h1><p>Workspace health and administrative activity</p></div>
      <div className="actions">
        <Button variant="outlined" href="/users">Manage access</Button>
        <Button variant="contained" href={elevated ? "/analytics" : "/organizations"}>{elevated ? "View member activity" : "View organizations"} →</Button>
      </div>
    </div>
    {!metrics && <Alert severity="warning">Platform totals are unavailable. Refresh to retry.</Alert>}
    <Metrics items={[
      {label:"Registered projects",value:metrics?.projects??"—",icon:<StorageRounded fontSize="small"/>,href:"/projects"},
      {label:"Organizations",value:metrics?.organizations??"—",icon:<ApartmentRounded fontSize="small"/>,href:"/organizations"},
      {label:"Active admins",value:metrics?.admins??"—",icon:<ShieldRounded fontSize="small"/>,href:"/users"},
      {label:"Admin actions · 24h",value:metrics?.recentAdminActions??"—",icon:<HistoryRounded fontSize="small"/>,href:"/audit?days=1"},
    ]}/>
    <div className="columns">
      <Stack spacing={2} sx={{minWidth:0}}>
        <section className="panel">
          <div className="panelHead"><h2>Active projects</h2><a href="/projects" className="jump">All projects →</a></div>
          {projects.error ? <p className="entry">Project health unavailable.</p> : !active.length ? <p className="entry">No active projects.</p> : <>
            <div className="entry">
              <strong>{active.length-pending.length} of {active.length} connected</strong>
              <div className="track" style={{width:"100%",height:7}}><i style={{width:(1-pending.length/active.length)*100+"%",background:"#11977c"}}/></div>
            </div>
            {sorted.slice(0,5).map(p=><div key={p.id} className="entry line">
              <div><strong>{p.display_name}</strong><small>{p.region}</small></div><Status value={p.connection_status}/>
            </div>)}
          </>}
        </section>
        <section className="panel">
          <div className="panelHead"><h2>Quick actions</h2></div>
          <div className="entry actions">
            <Button href="/organizations/new">+ New organization</Button>
            {elevated && <Button href="/editorial">Review articles</Button>}
            <Button href="/notifications">Check alerts</Button>
          </div>
        </section>
      </Stack>
      <section className="panel">
        <div className="panelHead"><h2>Latest admin actions</h2><a href="/audit" className="jump">Audit log →</a></div>
        {events.error ? <p className="entry">Audit feed unavailable.</p> : !events.data?.length ? <p className="entry">No actions recorded yet.</p> :
          events.data.map(e=><div className="entry" key={e.id}>
            <strong>{e.summary || e.action}</strong>
            <small>{e.action} · {new Date(e.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})} IST</small>
          </div>)}
      </section>
    </div>
  </Stack>;
}
