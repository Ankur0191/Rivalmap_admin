"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PlatformAdminContext } from "@/lib/auth/require-platform-admin";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";

export function AdminShell({admin,children}:{admin:Pick<PlatformAdminContext,"email"|"displayName"|"roles">;children:ReactNode}) {
  const elevated = admin.roles.includes("super_admin");
  const drawer = useRef<HTMLDialogElement>(null);
  const [compact,setCompact] = useState(false);
  useEffect(() => {
    try { setCompact(localStorage.getItem("rm.admin.compact")==="1"); } catch {}
  },[]);
  function toggle() {
    if (window.matchMedia("(max-width: 899px)").matches) return drawer.current?.showModal();
    setCompact(!compact);
    try { localStorage.setItem("rm.admin.compact",compact ? "0" : "1"); } catch {}
  }
  return <div className="shell">
    <a className="skip" href="#content">Skip to content</a>
    <aside className={compact ? "compact" : ""}><Sidebar elevated={elevated}/></aside>
    <dialog className="drawer" aria-label="Navigation" ref={drawer}
      onClick={e=>{if(e.target===drawer.current) drawer.current?.close()}}>
      <Sidebar elevated={elevated} close={()=>drawer.current?.close()}/>
    </dialog>
    <div className="workspace">
      <Topbar elevated={elevated} toggle={toggle} email={admin.email} displayName={admin.displayName}/>
      <main id="content" tabIndex={-1}>{children}</main>
    </div>
  </div>;
}
