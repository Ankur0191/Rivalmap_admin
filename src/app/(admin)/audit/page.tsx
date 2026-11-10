import type { Metadata } from "next";
import { Box, Card, CardContent, Stack, Typography } from "@mui/material";
import { createControlPlaneAdminClient, hasControlPlaneConfiguration } from "@/lib/supabase/admin";
export const metadata:Metadata={title:"Audit Logs"};
type AuditEvent={id:string;action:string;actor_user_id:string|null;target_type:string|null;target_id:string|null;summary:string|null;created_at:string};
export default async function AuditPage(){
 let events:AuditEvent[]=[];
 if(hasControlPlaneConfiguration()){try{const db=createControlPlaneAdminClient();const result=await db.from("admin_audit_events").select("id,action,actor_user_id,target_type,target_id,summary,created_at").order("created_at",{ascending:false}).limit(50);if(!result.error)events=result.data??[]}catch{events=[]}}
 return <Stack spacing={3}><Box><Typography variant="overline" color="primary.main" fontWeight={800} letterSpacing={1}>OBSERVABILITY</Typography><Typography variant="h4">Audit Logs</Typography><Typography color="text.secondary" sx={{mt:.7}}>Platform-wide administrative activity and change history.</Typography></Box>
  <Card><CardContent sx={{p:0}}>{events.length?<Box sx={{overflowX:"auto"}}><Box component="table" sx={{width:"100%",minWidth:760,borderCollapse:"collapse","& th,& td":{p:2,textAlign:"left",borderBottom:"1px solid",borderColor:"divider",fontSize:13},"& th":{bgcolor:"#f8fafc",color:"text.secondary"}}><thead><tr><th>Time</th><th>Action</th><th>Actor user ID</th><th>Target</th><th>Summary</th></tr></thead><tbody>{events.map(e=><tr key={e.id}><td>{new Date(e.created_at).toLocaleString("en-IN")}</td><td><strong>{e.action}</strong></td><td>{e.actor_user_id||"System"}</td><td>{e.target_type||"—"} {e.target_id||""}</td><td>{e.summary||"—"}</td></tr>)}</tbody></Box></Box>:<Box sx={{p:4,textAlign:"center"}}><Typography fontWeight={700}>No audit events to display</Typography><Typography variant="body2" color="text.secondary" sx={{mt:.7}}>Audit events will appear once the Control Plane is connected and administrative actions are enabled.</Typography></Box>}</CardContent></Card>
 </Stack>
}