import { Avatar, Box, Button, Chip, Stack, Typography } from "@mui/material";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import { signOut } from "@/app/(auth)/login/actions";

export function Topbar({
  email,
  displayName,
}: {
  email: string | null;
  displayName: string | null;
}) {
  const initials = (displayName || email || "RA")
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <Box
      component="header"
      sx={{
        minHeight: 76,
        bgcolor: "rgba(255,255,255,.88)",
        borderBottom: "1px solid",
        borderColor: "divider",
        px: { xs: 2, md: 3.5 },
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 2,
        position: "sticky",
        top: 0,
        zIndex: 10,
        backdropFilter: "blur(14px)",
      }}
    >
      <Box>
        <Typography
          variant="overline"
          color="text.secondary"
          sx={{ lineHeight: 1.2, letterSpacing: 1 }}
        >
          PLATFORM OPERATIONS
        </Typography>
        <Typography sx={{ fontWeight: 700, fontSize: 14 }}>
          Control Plane
        </Typography>
      </Box>

      <Stack
        direction="row"
        spacing={1.5}
        sx={{ alignItems: "center" }}
      >
        <Chip
          size="small"
          label="ADMIN ACCESS"
          color="success"
          variant="outlined"
          sx={{
            display: { xs: "none", sm: "inline-flex" },
            fontWeight: 700,
            letterSpacing: 0.4,
          }}
        />
        <Button
          aria-label="Notifications"
          color="inherit"
          sx={{ minWidth: 38, width: 38, height: 38, p: 0 }}
          href="/notifications"
        >
          <NotificationsNoneRoundedIcon fontSize="small" />
        </Button>
        <Avatar
          sx={{
            width: 34,
            height: 34,
            bgcolor: "#dceaf6",
            color: "#14527e",
            fontSize: 12,
            fontWeight: 800,
          }}
        >
          {initials || "RA"}
        </Avatar>
        <Box sx={{ display: { xs: "none", sm: "block" }, minWidth: 112 }}>
          <Typography
            noWrap
            sx={{ fontSize: 12.5, fontWeight: 700 }}
          >
            {displayName || "Platform Admin"}
          </Typography>
          <Typography variant="caption" color="text.secondary" noWrap>
            {email || "Authorized administrator"}
          </Typography>
        </Box>
        <Box component="form" action={signOut}>
          <Button type="submit" size="small" color="inherit" sx={{ color: "text.secondary", minWidth: 0 }}>
            Sign out
          </Button>
        </Box>
      </Stack>
    </Box>
  );
}
