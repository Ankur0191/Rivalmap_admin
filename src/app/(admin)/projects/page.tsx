import type { Metadata } from "next";
import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import { createControlPlaneAdminClient, hasControlPlaneConfiguration } from "@/lib/supabase/admin";
export const metadata:Metadata={title:"Project Registry"};
type Project={id:string;code:string;display_name:string;project_ref:string;lifecycle_status:string;connection_status:string;region:string|null};
export default async function ProjectsPage(){
 let projects:Project[]=[];let connected=false;
 if(hasControlPlaneConfiguration()){try{const db=createControlPlaneAdminClient();const result=await db.from("platform_projects").select("id,code,display_name,project_ref,lifecycle_status,connection_status,region").order("display_name");if(!result.error){projects=result.data??[];connected=true}}catch{connected=false}}
 return <Stack spacing={3}>
  <Box><Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1 }}>PLATFORM</Typography><Typography variant="h4">Project Registry</Typography><Typography color="text.secondary" sx={{mt:.7}}>The central directory of Rivalmap Supabase projects and their connection state.</Typography></Box>
  <Card><CardContent sx={{p:0}}>
   <Box sx={{p:2.5,borderBottom:"1px solid",borderColor:"divider"}}><Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}><Typography sx={{ fontWeight: 750 }}>Registered projects</Typography><Chip size="small" label={connected?projects.length+" registered":"Awaiting setup"} color={connected?"success":"default"} variant="outlined"/></Stack></Box>
   {projects.length?<Box sx={{overflowX:"auto"}}><Box component="table" sx={{width:"100%",borderCollapse:"collapse",minWidth:760,"& th,& td":{p:2,textAlign:"left",borderBottom:"1px solid",borderColor:"divider",fontSize:13},"& th":{color:"text.secondary",bgcolor:"#f8fafc",fontWeight:750}}}>
    <thead><tr><th>Project</th><th>Project ref</th><th>Region</th><th>Lifecycle</th><th>Connection</th></tr></thead><tbody>{projects.map(p=><tr key={p.id}><td><strong>{p.display_name}</strong><br/><small>{p.code}</small></td><td>{p.project_ref}</td><td>{p.region||"—"}</td><td>{p.lifecycle_status}</td><td>{p.connection_status}</td></tr>)}</tbody>
   </Box></Box>:<Box sx={{p:4,textAlign:"center"}}><Typography sx={{ fontWeight: 700 }}>No live project registry available yet</Typography><Typography color="text.secondary" variant="body2" sx={{mt:.7,maxWidth:520,mx:"auto"}}>{connected?"The registry is empty. Apply the Phase 1 seed migration to register the known Rivalmap projects.":"Connect the Control Plane Supabase project and apply the foundation migration. The known TIC, Lifestyle and legacy projects will then appear here."}</Typography></Box>}
  </CardContent></Card>
 </Stack>
}