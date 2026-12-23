import { Alert, Stack } from "@mui/material";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { Status } from "@/components/ui/metrics";

export const metadata={title:"Projects"};

export default async function ProjectsPage(){
  const actor = await requirePlatformAdmin();
  const elevated = actor.roles.includes("super_admin");
  const {data,error} = await createControlPlaneAdminClient().from("platform_projects")
    .select("id,code,display_name,project_ref,lifecycle_status,connection_status,region").order("display_name");
  return <Stack>
    <div className="heading">
      <div><h1>Projects</h1><p>Connection status and deployment details for registered projects.</p></div>
      <a className="jump" href="/organizations">Workspace directory →</a>
    </div>
    {error ? <Alert severity="warning">Could not load the project registry. Refresh to retry.</Alert> :
      !data?.length ? <Alert severity="info">No registered projects yet.</Alert> :
      <div className="tiles">
        {data.map(p=><section className="panel tile" key={p.id}>
          <div className="heading"><Status value={p.connection_status}/><small>{p.lifecycle_status}</small></div>
          <h2>{p.display_name}</h2><small>{p.code}</small>
          <dl><dt>Region</dt><dd>{p.region || "Unspecified"}</dd><dt>Project reference</dt><dd><code>{p.project_ref}</code></dd></dl>
          {elevated && p.code==="tic_rivalmap" ? <a className="jump" href="/analytics">Member activity →</a> :
            elevated && p.code==="lifestyle_rivalmap" ? <a className="jump" href="/intelligence">Explore intelligence →</a> :
            <a className="jump" href="/notifications">Check notifications →</a>}
        </section>)}
      </div>}
  </Stack>;
}
