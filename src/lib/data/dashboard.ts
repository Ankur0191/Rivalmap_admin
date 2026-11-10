import "server-only";
import { createControlPlaneAdminClient, hasControlPlaneConfiguration } from "@/lib/supabase/admin";
export type DashboardMetrics={projects:number;organizations:number;admins:number;recentAdminActions:number};
export async function getDashboardMetrics():Promise<DashboardMetrics|null>{
 if(!hasControlPlaneConfiguration())return null;
 try{
  const db=createControlPlaneAdminClient();const since=new Date(Date.now()-86400000).toISOString();
  const [projects,organizations,admins,actions]=await Promise.all([
   db.from("platform_projects").select("id",{count:"exact",head:true}),
   db.from("platform_organizations").select("id",{count:"exact",head:true}),
   db.from("platform_admins").select("user_id",{count:"exact",head:true}).eq("status","active"),
   db.from("admin_audit_events").select("id",{count:"exact",head:true}).gte("created_at",since)
  ]);
  if(projects.error||organizations.error||admins.error||actions.error)return null;
  return {projects:projects.count??0,organizations:organizations.count??0,admins:admins.count??0,recentAdminActions:actions.count??0};
 }catch{return null}
}