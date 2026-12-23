"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AnalyticsRounded, ApartmentRounded, AssignmentTurnedInRounded,
  DashboardRounded, DatasetRounded, FactCheckRounded, GroupRounded,
  HistoryRounded, SettingsRounded, NotificationsNoneRounded,
} from "@mui/icons-material";

export function destinations(elevated: boolean) {
  return [
    { group: "Workspace", label: "Overview", href: "/dashboard", icon: DashboardRounded },
    { group: "Workspace", label: "Projects", href: "/projects", icon: DatasetRounded },
    { group: "Workspace", label: "Organizations", href: "/organizations", icon: ApartmentRounded },
    { group: "Workspace", label: "Users & executives", href: "/users", icon: GroupRounded },
    ...(elevated ? [
      { group: "Insights", label: "Member activity", href: "/analytics", icon: AnalyticsRounded },
      { group: "Insights", label: "Intelligence", href: "/intelligence", icon: FactCheckRounded },
      { group: "Insights", label: "Editorial reviews", href: "/editorial", icon: AssignmentTurnedInRounded },
    ] : []),
    { group: "Operations", label: "Audit log", href: "/audit", icon: HistoryRounded },
    { group: "Operations", label: "Notifications", href: "/notifications", icon: NotificationsNoneRounded },
    { group: "Operations", label: "Settings", href: "/settings", icon: SettingsRounded },
  ];
}

export function Sidebar({ elevated, close }: { elevated: boolean; close?: () => void }) {
  const path = usePathname();
  const items = destinations(elevated);
  return <nav className="side" aria-label="Administration">
    <div className="brand"><b>R</b><span>RivalMap <small>Admin</small></span>
      {close && <button aria-label="Close menu" onClick={close}>×</button>}
    </div>
    {items.map(({group,label,href,icon: Icon},i) =>
      <div key={href}>
        {items[i-1]?.group !== group && <div className="group"><span>{group}</span></div>}
        <Link href={href} onClick={close} prefetch={false} title={label} aria-label={label}
          aria-current={path===href || path.startsWith(href+"/") ? "page" : undefined}>
          <Icon fontSize="small"/><span>{label}</span>
        </Link>
      </div>)}
  </nav>;
}
