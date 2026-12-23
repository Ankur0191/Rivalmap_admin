"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MenuRounded, SearchRounded, NotificationsNoneRounded, CloseRounded } from "@mui/icons-material";
import { signOut } from "@/app/(auth)/login/actions";
import { destinations } from "./sidebar";

type Props = {email:string|null; displayName:string|null; elevated:boolean; toggle:()=>void};

export function Topbar({email,displayName,elevated,toggle}:Props) {
  const path = usePathname();
  const items = destinations(elevated);
  const current = items.find(i=>path===i.href || path.startsWith(i.href+"/"));
  const modal = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const account = useRef<HTMLDetailsElement>(null);
  const [query,setQuery] = useState("");
  const matches = items.filter(i=>(i.label+" "+i.href+" "+i.group).toLowerCase().includes(query.trim().toLowerCase()));
  function openSearch() {
    if(account.current) account.current.open=false;
    modal.current?.showModal();
    search.current?.focus();
  }
  useEffect(()=>{
    function keys(e:KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase()==="k") {
        e.preventDefault();
        if(!document.querySelector("dialog[open]")) openSearch();
      }
      if(e.key==="Escape" && account.current) account.current.open=false;
    }
    function outside(e:PointerEvent) {
      if(account.current && !account.current.contains(e.target as Node)) account.current.open=false;
    }
    document.addEventListener("keydown",keys);
    document.addEventListener("pointerdown",outside);
    return ()=>{document.removeEventListener("keydown",keys);document.removeEventListener("pointerdown",outside)};
  },[]);
  return <header className="top">
    <button onClick={toggle} aria-label="Toggle navigation"><MenuRounded fontSize="small"/></button>
    <span className="crumb">{current?.group} &nbsp; / </span>
    <Link href={current?.href || "/dashboard"} prefetch={false}>{current?.label || "Admin"}</Link>
    <button className="finder" onClick={openSearch} aria-label="Find a page"><SearchRounded fontSize="small"/><span>Find a page</span><kbd>Ctrl K</kbd></button>
    <Link href="/notifications" aria-label="Notifications"><NotificationsNoneRounded fontSize="small"/></Link>
    <details ref={account} className="account">
      <summary aria-label="Account menu">{(displayName||email||"A").slice(0,1).toUpperCase()}</summary>
      <div className="panel">
        <strong>{displayName || "Administrator"}</strong><small>{email}</small>
        <Link href="/settings" onClick={()=>{if(account.current) account.current.open=false}}>Account settings</Link>
        <form action={signOut}><button type="submit">Sign out</button></form>
      </div>
    </details>
    <dialog ref={modal} className="palette" aria-label="Find a page" onClose={()=>setQuery("")}
      onClick={e=>{if(e.target===modal.current) modal.current?.close()}}
      onKeyDown={e=>{
        const links = Array.from(e.currentTarget.querySelectorAll("a"));
        if(e.key==="Enter" && e.target===search.current) { e.preventDefault(); links[0]?.click(); }
        if(e.key==="ArrowDown" || e.key==="ArrowUp") {
          e.preventDefault();
          const index=links.indexOf(document.activeElement as HTMLAnchorElement);
          const next=index+(e.key==="ArrowDown" ? 1 : -1);
          (links[next] || search.current)?.focus();
        }
      }}>
      <div className="line"><SearchRounded/><input ref={search} value={query} onChange={e=>setQuery(e.target.value)}
        placeholder="Find a page…" aria-label="Search pages"/>
        <button aria-label="Close search" onClick={()=>modal.current?.close()}><CloseRounded/></button></div>
      {matches.map(({href,label,icon:Icon})=><Link key={href} href={href} prefetch={false} onClick={()=>modal.current?.close()}><Icon fontSize="small"/>{label}</Link>)}
      {!matches.length && <p>No matching pages. Try another name.</p>}
    </dialog>
  </header>;
}
