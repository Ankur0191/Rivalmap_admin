import { Alert, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";

export const metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function Notifications() {
  await requirePlatformAdmin();
  const db = createControlPlaneAdminClient();
  const [projects,events] = await Promise.all([
    db.from("platform_projects").select("id,display_name,connection_status,metadata").eq("lifecycle_status","active"),
    db.from("admin_audit_events").select("id,action,summary,created_at").neq("action","analytics.read")
      .order("created_at",{ascending:false}).limit(20),
  ]);
  return <Stack spacing={2}>
    <div className="heading"><div><h1>Notifications</h1><p>Active project status and the latest administrative changes</p></div><Button variant="outlined" href="/notifications">Refresh</Button></div>
    {projects.error && <Alert severity="warning">Project status unavailable.</Alert>}
    {projects.data?.length===0 && <Alert severity="info">No active projects to monitor.</Alert>}
    {projects.data?.map(project=>{
      const monitor = project.metadata?.scheduled_workspace_monitor;
      const issue = project.connection_status !== "connected" || (monitor && monitor.status !== "healthy");
      return <Alert key={project.id} severity={issue ? "warning" : "success"}
        action={<Button href={monitor ? "/organizations" : "/projects"}>Inspect</Button>}>
        {project.display_name} · {project.connection_status}
        {monitor && <> · Monitor {String(monitor.status)} · {Number(monitor.issue_count||0)} findings</>}
      </Alert>;
    })}
    <Card><CardContent><Typography variant="h6">Recent administrative changes</Typography>
      {events.error && <Alert severity="warning">The audit feed could not be loaded.</Alert>}
      {events.data?.length === 0 && <Typography>No changes recorded yet.</Typography>}
      {events.data?.map(event=><div key={event.id} style={{padding:"12px 0",borderBottom:"1px solid #e1e8ef"}}>
        <Typography>{event.summary||event.action}</Typography>
        <Typography color="text.secondary" variant="caption">{event.action} · {new Date(event.created_at).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"short"})+" IST"}</Typography>
      </div>)}
      <Button href="/audit">View audit log</Button>
    </CardContent></Card>
  </Stack>;
}
