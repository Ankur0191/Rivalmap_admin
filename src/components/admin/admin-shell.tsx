import type { ReactNode } from "react";
import { Box } from "@mui/material";
import type { PlatformAdminContext } from "@/lib/auth/require-platform-admin";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
export function AdminShell({admin,children}:{admin:PlatformAdminContext;children:ReactNode}){
 return <Box sx={{display:"flex",minHeight:"100vh",bgcolor:"background.default"}}><Sidebar/><Box sx={{minWidth:0,flex:1,display:"flex",flexDirection:"column"}}><Topbar email={admin.email} displayName={admin.displayName}/><Box component="main" sx={{width:"100%",maxWidth:1680,mx:"auto",p:{xs:2,md:3.5},flex:1}}>{children}</Box></Box></Box>
}