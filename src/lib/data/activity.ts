import "server-only";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { cookies } from "next/headers";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createTICAdminClient, hasTICAdminConfiguration } from "@/lib/supabase/tic-admin";
import type { Member, Visit } from "./engagement";

type Workspace = { id: string; label: string };
type Report = { days: number; workspaces: Workspace[]; workspace: string; members: Member[]; visits: Visit[]; error: string };

export async function loadActivity(requested: string, period: string): Promise<Report> {
  const actor = await requireSuperAdmin();
  const requestedPeriod = Number(period || (await cookies()).get("rm-period-"+actor.userId)?.value);
  const days = [1,7,30].includes(requestedPeriod) ? requestedPeriod : 7;
  const report: Report = { days, workspaces: [], workspace: "", members: [], visits: [], error: "" };
  const fail = (error: string) => ({ ...report, visits: [], error });
  try {
    if (!hasTICAdminConfiguration()) return fail("Configure the server-only TIC Supabase URL and service role in the admin deployment.");
    const control = createControlPlaneAdminClient();
    const { data: project } = await control.from("platform_projects").select("id")
      .eq("code","tic_rivalmap").eq("lifecycle_status","active").eq("connection_status","connected").maybeSingle();
    if (!project) return fail("Connect the active TIC project in Project Registry.");
    const { data: links, error } = await control.from("platform_org_connections")
      .select("remote_organization_id,remote_slug,platform_organization_id")
      .eq("platform_project_id",project.id).eq("connection_status","connected").not("remote_organization_id","is",null);
    if (error || !links?.length) return fail("No connected TIC workspace is available.");
    const orgs = await control.from("platform_organizations").select("id,canonical_name")
      .in("id",links.map(l => l.platform_organization_id)).eq("lifecycle_status","active").order("canonical_name");
    if (orgs.error) return fail("Could not load active organizations.");
    report.workspaces = orgs.data.flatMap(o => links.filter(l => l.platform_organization_id === o.id)
      .map(l => ({ id: String(l.remote_organization_id), label: String(o.canonical_name) })));
    const selected = report.workspaces.find(w => w.id === requested) ?? (!requested ? report.workspaces[0] : null);
    if (!selected) return fail("Choose an active, connected TIC workspace.");
    report.workspace = selected.id;
    const audit = await control.from("admin_audit_events").insert({
      actor_user_id:actor.userId, actor_email:actor.email, action:"analytics.read",
      target_type:"workspace", target_id:selected.id, project_code:"tic_rivalmap",
      summary:"Viewed TIC member engagement", metadata:{days},
    });
    if (audit.error) return fail("Unable to record analytics access in the audit log.");
    const db = createTICAdminClient();
    for (let start=0; ; start+=500) {
      const result = await db.from("organization_members").select("id,role,profiles(full_name)")
        .eq("organization_id",selected.id).order("id").range(start,start+499);
      if (result.error) return fail("The TIC membership directory could not be read.");
      for (const row of result.data) {
        const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        report.members.push({ id: row.id, role: row.role, name: profile?.full_name || "Member " + row.id.slice(0,8) });
      }
      if (result.data.length < 500) break;
    }
    const until = Date.now();
    const ids = new Set(report.members.map(m => m.id));
    for (let start=0; ; start+=500) {
      const result = await db.rpc("rm_activity_visits",{
        workspace:selected.id, since_at:new Date(until-days*86400000).toISOString(), until_at:new Date(until).toISOString(),
      }).order("started_at",{ascending:false}).order("visit_id").order("member_id").order("session_id").order("screen")
        .range(start,start+499);
      if (result.error) return fail("Activity unavailable. Check the TIC connection and apply the member activity migration in the demo database.");
      const batch = result.data as Visit[];
      if (start >= 25000 && batch.length) return fail("Too many visits for this report. Choose a shorter period.");
      report.visits.push(...batch.filter(v => ids.has(v.member_id)));
      if (batch.length < 500) break;
    }
    return report;
  } catch {
    return fail("Cannot reach the Control Plane or TIC database. Check the server connections and refresh.");
  }
}
