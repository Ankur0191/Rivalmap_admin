import { Box, Button, Card, CardContent, Stack, Typography } from "@mui/material";
import SettingsSuggestRoundedIcon from "@mui/icons-material/SettingsSuggestRounded";
import NextLink from "@/components/ui/next-link";
export default function SetupPage(){
 return <Box sx={{minHeight:"100vh",display:"grid",placeItems:"center",p:3,bgcolor:"background.default"}}><Card sx={{width:"100%",maxWidth:620}}><CardContent sx={{p:{xs:3,sm:4}}}><Stack spacing={2}>
  <SettingsSuggestRoundedIcon color="primary" sx={{fontSize:38}}/><Typography variant="h5">Control Plane setup required</Typography>
  <Typography color="text.secondary">The application foundation is installed, but the dedicated Control Plane Supabase project has not yet been connected or its foundation migration applied.</Typography>
  <Box component="ol" sx={{pl:2.5,color:"text.secondary","& li":{mb:1}}}>
   <li>Create the Control Plane Supabase project in the selected Supabase organization.</li><li>Set the public URL, publishable key and server-only secret key in the deployment environment.</li><li>Apply the migration in <code>supabase/migrations</code>.</li><li>Create the first administrator using the bootstrap instructions in <code>docs/PHASE_1.md</code>.</li>
  </Box>
  <Button component={NextLink} href="/login" variant="outlined" sx={{alignSelf:"flex-start"}}>Return to sign in</Button>
 </Stack></CardContent></Card></Box>
}