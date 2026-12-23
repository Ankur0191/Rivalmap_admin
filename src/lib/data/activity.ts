import "server-only";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { cookies } from "next/headers";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createTICAdminClient, hasTICAdminConfiguration } from "@/lib/supabase/tic-admin";
import type { Member, Visit } from "./engagement";

type Workspace = { id: string; label: string };
type Report = { days: number; workspaces: Workspace[]; workspace: string; members: Member[]; visits: Visit[]; error: string; warning: string };

function readError(stage: string, status: number, error: { code?: string; message?: string }) {
  const code = /^[A-Z0-9]{4,12}$/.test(error.code || "") ? error.code : "";
  const ref = [status, code].filter(Boolean).join(" / ") || "network";
  const prefix = stage + " (" + ref + "). ";
  // Never forward raw PostgREST messages, request headers or environment values.
  if (status === 401 || /invalid api key|invalid jwt/i.test(error.message || ""))
    return prefix + "TIC credentials rejected. Check that TIC_SUPABASE_URL and TIC_SUPABASE_SERVICE_ROLE_KEY belong to the same demo project in the admin production environment. Redeploy after changing them.";
  if (status === 403 || code === "42501")
    return prefix + "TIC access denied. Verify the server-only service role and its database grants.";
  if (code === "PGRST202" || code === "42883")
    return prefix + "The activity function is missing from this project's API. Check the TIC project URL and Supabase schema cache.";
  if (status === 404 || code === "42P01" || code === "PGRST205")
    return prefix + "Check that TIC_SUPABASE_URL points to the demo project root and that the public schema is exposed.";
  if (!status) return prefix + "The admin server could not reach TIC Supabase. Check the project URL.";
  return prefix + "Check the TIC database connection and API schema.";
}

export async function loadActivity(requested: string, period: string): Promise<Report> {
  const actor = await requireSuperAdmin();
  const requestedPeriod = Number(period || (await cookies()).get("rm-period-"+actor.userId)?.value);
  const days = [1,7,30].includes(requestedPeriod) ? requestedPeriod : 7;
  const report: Report = { days, workspaces: [], workspace: "", members: [], visits: [], error: "", warning: "" };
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
    // Activity is scoped by the verified Control Plane mapping. Load it independently
    // of profile metadata so an unavailable relationship cannot erase the report.
    const until = Date.now();
    for (let start=0; ; start+=500) {
      const result = await db.rpc("rm_activity_visits",{
        workspace:selected.id, since_at:new Date(until-days*86400000).toISOString(), until_at:new Date(until).toISOString(),
      }).order("started_at",{ascending:false}).order("visit_id").order("member_id").order("session_id").order("screen")
        .range(start,start+499);
      if (result.error) return fail(readError("Activity read failed", result.status, result.error));
      const batch = result.data as Visit[];
      if (start >= 25000 && batch.length) return fail("Too many visits for this report. Choose a shorter period.");
      report.visits.push(...batch);
      if (batch.length < 500) break;
    }
    const roster = new Map<string, Member>();
    const fallback = (id: string) => "Member " + id.slice(0, 8);
    const names = new Map<string, string>();
    let directoryComplete = true;
    try {
      for (let start=0; ; start+=500) {
        const members = await db.from("organization_members").select("id,user_id,role")
          .eq("organization_id", selected.id).order("id").range(start, start+499);
        if (members.error) {
          if (members.status === 401 || members.status === 403 || members.error.code === "42501")
            return fail(readError("Membership read failed", members.status, members.error));
          report.warning = readError("Membership read failed", members.status, members.error);
          directoryComplete = false;
          break;
        }
        const rows = members.data as { id: string; user_id: string; role: string }[];
        for (const row of rows) {
          roster.set(row.id, {id:row.id, role:row.role || "—", name:fallback(row.id)});
        }
        // Keep the IN list short, and only request profiles for verified members.
        for (let offset=0; offset<rows.length; offset+=50) {
          const subset = rows.slice(offset, offset+50);
          const users = subset.map(row=>row.user_id).filter(Boolean);
          if (!users.length) continue;
          const profiles = await db.from("profiles").select("id,full_name").in("id",users);
          if (profiles.error) {
            report.warning = readError("Profile names unavailable", profiles.status, profiles.error);
            continue;
          }
          for (const profile of profiles.data) {
            if (profile.full_name?.trim()) names.set(profile.id, profile.full_name.trim());
          }
          for (const row of subset) {
            const name = names.get(row.user_id);
            if (name) roster.set(row.id, { id:row.id, name, role:row.role || "—" });
          }
        }
        if (rows.length < 500) break;
      }
    } catch {
      directoryComplete = false;
      report.warning = "The TIC directory is temporarily unavailable. Member IDs are shown where names are missing.";
    }
    if (directoryComplete) {
      report.visits = report.visits.filter(visit=>roster.has(visit.member_id));
    } else {
      for (const {member_id: id} of report.visits) {
        if (!roster.has(id)) roster.set(id, { id, name:fallback(id), role:"—" });
      }
    }
    report.members = [...roster.values()].sort((a,b)=>a.name.localeCompare(b.name));
    return report;
  } catch {
    return fail("Cannot reach the Control Plane or TIC database. Check the server connections and refresh.");
  }
}
