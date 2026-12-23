import { notFound, redirect } from "next/navigation";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { Alert, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import { requirePlatformAdmin } from "@/lib/auth/require-platform-admin";
import { createControlPlaneAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasTICAdminConfiguration } from "@/lib/supabase/tic-admin";
import { hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";

export const metadata = { title: "Platform settings" };

async function saveSettings(form: FormData) {
  "use server";
  const actor = await requirePlatformAdmin();
  const name = String(form.get("name") || "").trim();
  const days = String(form.get("days"));
  if (!name || name.length > 80 || !["1","7","30"].includes(days)) redirect("/settings?result=invalid");
  const db = createControlPlaneAdminClient();
  const audit = await db.from("admin_audit_events").insert({
    actor_user_id:actor.userId, actor_email:actor.email, action:"settings.update_requested",
    target_type:"platform_admin", target_id:actor.userId, summary:"Requested personal settings change",
  });
  if (audit.error) redirect("/settings?result=failed");
  const result = await db.from("platform_admins").update({display_name:name})
    .eq("user_id",actor.userId).eq("status","active").select("user_id").single();
  if (result.error) redirect("/settings?result=failed");
  const jar = await cookies();
  jar.set("rm-period-"+actor.userId,days,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/",maxAge:31536000});
  revalidatePath("/","layout");
  redirect("/settings?result=saved");
}

export default async function Settings({params,searchParams}:{
  params: Promise<{section:string}>; searchParams:Promise<{result?:string}>;
}) {
  if ((await params).section !== "settings") notFound();
  const actor = await requirePlatformAdmin();
  const auth = await createSupabaseServerClient();
  const assurance = await auth.auth.mfa.getAuthenticatorAssuranceLevel();
  const days = (await cookies()).get("rm-period-"+actor.userId)?.value || "7";
  const result = (await searchParams).result;
  return <Stack spacing={2.5}>
    <div className="heading"><div><h1>Settings</h1><p>Personal preferences, session security and connected services</p></div></div>
    {result === "saved" && <Alert severity="success">Preferences saved.</Alert>}
    {(result === "invalid" || result === "failed") && <Alert severity="error">Could not save your preferences. Check your name and try again.</Alert>}
    <div className="columns prefs">
    <Card><CardContent><Stack component="form" action={saveSettings} spacing={2} sx={{width:"100%"}}>
      <Typography variant="h6">Your account</Typography>
      <Typography>{actor.email} · {actor.roles.map(role=>role.replaceAll("_"," ")).join(", ")}</Typography>
      <label>Display name<input name="name"  required maxLength={80} defaultValue={actor.displayName||""}/></label>
      <label>Default analytics period on this browser
        <select  name="days" defaultValue={days}>
          <option value="1">Last 24 hours</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option>
        </select>
      </label>
      <Button type="submit" variant="contained">Save preferences</Button>
    </Stack></CardContent></Card>
    <Stack spacing={2}>
    <Card><CardContent>
      <Typography variant="h6">Session security</Typography>
      <Typography>{assurance.error ? "Verification status unavailable" : assurance.data.currentLevel === "aal2" ? "Multi-factor verification completed" : "Single-factor session"}</Typography>
      <Button href="/audit">Review audit log</Button><Button href="/users">Manage access</Button>
    </CardContent></Card>
    <Card><CardContent>
      <Typography variant="h6">Server configuration</Typography>
      <Typography>TIC RivalMap · {hasTICAdminConfiguration() ? "Configured" : "Missing credentials"}</Typography>
      <Typography>Lifestyle · {hasLifestyleAdminConfiguration() ? "Configured" : "Missing credentials"}</Typography>
      <Button href="/projects">Project registry</Button><Button href="/notifications">Check operations</Button>
    </CardContent></Card>
    </Stack></div>
  </Stack>;
}
