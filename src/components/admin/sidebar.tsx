"use client";

import NextLink from "@/components/ui/next-link";
import { usePathname } from "next/navigation";
import {
  AnalyticsRounded,
  ApartmentRounded,
  AssignmentTurnedInRounded,
  DashboardRounded,
  DatasetRounded,
  FactCheckRounded,
  GroupRounded,
  HistoryRounded,
  SettingsRounded,
  ShieldRounded,
} from "@mui/icons-material";
import {
  Box,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from "@mui/material";

const sections = [
  {
    label: "PLATFORM",
    items: [
      { label: "Command Centre", href: "/dashboard", icon: DashboardRounded },
      { label: "Project Registry", href: "/projects", icon: DatasetRounded },
      { label: "Organizations", href: "/organizations", icon: ApartmentRounded },
    ],
  },
  {
    label: "CONTROL",
    items: [
      { label: "Users & Executives", href: "/users", icon: GroupRounded },
      { label: "Intelligence Explorer", href: "/intelligence", icon: FactCheckRounded },
      { label: "Editorial & Reviews", href: "/editorial", icon: AssignmentTurnedInRounded },
    ],
  },
  {
    label: "OBSERVABILITY",
    items: [
      { label: "Product Analytics", href: "/analytics", icon: AnalyticsRounded },
      { label: "Audit Logs", href: "/audit", icon: HistoryRounded },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <Box
      component="aside"
      sx={{
        width: { xs: 68, md: 264 },
        flexShrink: 0,
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        bgcolor: "#142b46",
        color: "#f4f7fb",
        px: { xs: 1, md: 2 },
        py: 2.5,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: { xs: "center", md: "flex-start" },
          gap: 1.4,
          px: 1,
          mb: 3.5,
        }}
      >
        <Box
          sx={{
            width: 38,
            height: 38,
            borderRadius: 2.2,
            bgcolor: "#1e6da8",
            display: "grid",
            placeItems: "center",
          }}
        >
          <ShieldRounded sx={{ color: "#fff" }} />
        </Box>
        <Box sx={{ display: { xs: "none", md: "block" } }}>
          <Typography sx={{ fontWeight: 800, letterSpacing: 0.5, lineHeight: 1.15 }}>
            RIVALMAP
          </Typography>
          <Typography
            variant="caption"
            sx={{ color: "rgba(235,243,251,.66)", letterSpacing: 1.1 }}
          >
            SUPER ADMIN
          </Typography>
        </Box>
      </Box>

      {sections.map((section) => (
        <Box key={section.label} sx={{ mb: 2.5 }}>
          <Typography
            variant="caption"
            sx={{
              display: { xs: "none", md: "block" },
              px: 1.2,
              mb: 0.9,
              color: "rgba(235,243,251,.48)",
              fontWeight: 750,
              letterSpacing: 1.1,
            }}
          >
            {section.label}
          </Typography>
          <List disablePadding>
            {section.items.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/dashboard" && pathname.startsWith(item.href));
              const Icon = item.icon;

              return (
                <ListItemButton
                  key={item.href}
                  component={NextLink}
                  href={item.href}
                  selected={active}
                  sx={{
                    borderRadius: 2,
                    px: 1.2,
                    py: 1,
                    mb: 0.35,
                    justifyContent: { xs: "center", md: "flex-start" },
                    color: active ? "#fff" : "rgba(235,243,251,.75)",
                    "&.Mui-selected": {
                      bgcolor: "rgba(73,153,211,.22)",
                      color: "#fff",
                    },
                    "&.Mui-selected:hover": {
                      bgcolor: "rgba(73,153,211,.28)",
                    },
                    "&:hover": { bgcolor: "rgba(255,255,255,.07)" },
                  }}
                >
                  <ListItemIcon
                    sx={{
                      minWidth: { xs: 0, md: 36 },
                      mr: { xs: 0, md: 1 },
                      color: "inherit",
                    }}
                  >
                    <Icon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    sx={{ display: { xs: "none", md: "block" } }}
                    primary={item.label}
                    slotProps={{
                      primary: {
                        sx: {
                          fontSize: 13.5,
                          fontWeight: active ? 700 : 550,
                        },
                      },
                    }}
                  />
                </ListItemButton>
              );
            })}
          </List>
        </Box>
      ))}

      <Box sx={{ flexGrow: 1 }} />
      <Divider sx={{ borderColor: "rgba(255,255,255,.12)", mb: 1.5 }} />
      <List disablePadding>
        <ListItemButton
          component={NextLink}
          href="/settings"
          sx={{ borderRadius: 2, color: "rgba(235,243,251,.72)" }}
        >
          <ListItemIcon sx={{ minWidth: 36, color: "inherit" }}>
            <SettingsRounded fontSize="small" />
          </ListItemIcon>
          <ListItemText
            sx={{ display: { xs: "none", md: "block" } }}
            primary="Settings"
            slotProps={{ primary: { sx: { fontSize: 13.5 } } }}
          />
        </ListItemButton>
      </List>
      <Typography
        variant="caption"
        sx={{
          color: "rgba(235,243,251,.42)",
          px: 1.2,
          pt: 1.5,
          display: { xs: "none", md: "block" },
        }}
      >
        Platform control plane · v0.1
      </Typography>
    </Box>
  );
}
