"use client";

import type { ReactNode } from "react";
import { CssBaseline, ThemeProvider, createTheme } from "@mui/material";

const theme = createTheme({
  palette:{
    primary:{main:"#2459cf"}, secondary:{main:"#566884"},
    background:{default:"#f5f7fb",paper:"#fff"},
    text:{primary:"#152541",secondary:"#546681"},
    success:{main:"#08775e"}, warning:{main:"#975407"}, error:{main:"#bd3749"}, divider:"#e1e7ef"
  },
  shape:{borderRadius:10},
  typography:{
    fontFamily:'Inter,"Segoe UI",system-ui,sans-serif',
    h4:{fontSize:24,fontWeight:740,letterSpacing:"-.035em"},
    h5:{fontSize:20,fontWeight:720,letterSpacing:"-.025em"},
    h6:{fontSize:16,fontWeight:680,letterSpacing:"-.015em"},
    body1:{fontSize:14,lineHeight:1.55}, body2:{fontSize:13,lineHeight:1.55},
    overline:{fontSize:11,lineHeight:1.6},
    button:{fontSize:13,fontWeight:650,textTransform:"none"}
  },
  components:{
    MuiCard:{styleOverrides:{root:{border:"1px solid #dfe6ef",boxShadow:"0 2px 4px #172b4505"}}},
    MuiCardContent:{styleOverrides:{root:{padding:16,"&:last-child":{paddingBottom:16}}}},
    MuiButton:{defaultProps:{disableElevation:true},styleOverrides:{root:{borderRadius:7,minHeight:34}}},
    MuiTextField:{defaultProps:{size:"small"}},
    MuiFormControl:{defaultProps:{size:"small"}},
    MuiOutlinedInput:{styleOverrides:{root:{borderRadius:7,fontSize:14}}},
    MuiChip:{styleOverrides:{root:{fontSize:12,fontWeight:600}}},
    MuiTab:{styleOverrides:{root:{minHeight:44,textTransform:"none"}}},
    MuiTabs:{styleOverrides:{root:{minHeight:44}}},
    MuiTableRow:{styleOverrides:{root:{"tbody &:hover":{background:"#f4f8ff"}}}},
    MuiTableCell:{styleOverrides:{
      root:{fontSize:13,padding:"11px 14px",fontVariantNumeric:"tabular-nums"},
      head:{fontSize:12,color:"#495c77",fontWeight:650,background:"#f6f8fc",whiteSpace:"nowrap"},
    }},
  }
});

export function AppProviders({children}:{children:ReactNode}) {
  return <ThemeProvider theme={theme}><CssBaseline/>{children}</ThemeProvider>;
}
