import "server-only";
import { createClient } from "@supabase/supabase-js";
export function createControlPlaneAdminClient(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL; const key=process.env.SUPABASE_SECRET_KEY;
 if(!url||!key)throw new Error("Control Plane server credentials are not configured.");
 return createClient(url,key,{auth:{autoRefreshToken:false,detectSessionInUrl:false,persistSession:false}});
}
export function hasControlPlaneConfiguration(){return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY&&process.env.SUPABASE_SECRET_KEY)}