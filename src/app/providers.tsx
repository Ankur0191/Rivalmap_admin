"use client";
import type { ReactNode } from "react";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";
const theme=createTheme({
  palette:{mode:"light",primary:{main:"#1769aa",dark:"#104a7a",light:"#4e91c5"},secondary:{main:"#5d7188"},background:{default:"#f4f7fb",paper:"#fff"},text:{primary:"#172b45",secondary:"#65768b"},success:{main:"#278568"},warning:{main:"#c18432"},error:{main:"#bf5157"},divider:"#e6ebf1"},
  shape:{borderRadius:12},
  typography:{fontFamily:'Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',h4:{fontWeight:750,letterSpacing:"-.035em"},h5:{fontWeight:720,letterSpacing:"-.025em"},h6:{fontWeight:700,letterSpacing:"-.02em"},button:{fontWeight:650,textTransform:"none"}},
  components:{MuiCard:{styleOverrides:{root:{border:"1px solid #e7edf3",boxShadow:"0 2px 8px rgba(22,43,69,.035)"}}},MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{borderRadius:10,textTransform:"none"}}},MuiTableCell:{styleOverrides:{head:{color:"#65768b",fontWeight:700,background:"#f8fafc"}}}}
});
export function AppProviders({children}:{children:ReactNode}){return <ThemeProvider theme={theme}><CssBaseline/>{children}</ThemeProvider>}