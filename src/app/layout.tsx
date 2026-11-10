import type { Metadata } from "next";
import type { ReactNode } from "react";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { AppProviders } from "./providers";
import "./globals.css";
export const metadata:Metadata={title:{default:"Rivalmap Super Admin",template:"%s | Rivalmap Super Admin"},description:"Central administration and operational control for the Rivalmap platform ecosystem.",robots:{index:false,follow:false}};
export default function RootLayout({children}:{children:ReactNode}){return <html lang="en"><body><AppRouterCacheProvider options={{enableCssLayer:true}}><AppProviders>{children}</AppProviders></AppRouterCacheProvider></body></html>}