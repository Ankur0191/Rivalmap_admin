import {
  Box,
  Button,
  Card,
  CardContent,
  Stack,
  Typography,
} from "@mui/material";
import SettingsSuggestRoundedIcon from "@mui/icons-material/SettingsSuggestRounded";
import NextLink from "@/components/ui/next-link";

export default function SetupPage() {
  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        p: 3,
        bgcolor: "background.default",
      }}
    >
      <Card sx={{ width: "100%", maxWidth: 620 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={2}>
            <SettingsSuggestRoundedIcon color="primary" sx={{ fontSize: 38 }} />
            <Typography variant="h5">Finish Control Plane activation</Typography>
            <Typography color="text.secondary">
              The Rivalmap Control Plane project is connected and its database
              foundation is installed. The application still needs its
              server-only credential and the first Super Admin account.
            </Typography>

            <Box
              component="ol"
              sx={{
                pl: 2.5,
                color: "text.secondary",
                "& li": { mb: 1.2 },
              }}
            >
              <li>
                In Vercel → Project Settings → Environment Variables, set
                <code> SUPABASE_SECRET_KEY </code>
                using the Control Plane project&apos;s secret API key. Keep it
                server-only; never use a <code>NEXT_PUBLIC_</code> prefix.
              </li>
              <li>
                Redeploy the Production environment so the new server
                credential is available to the application.
              </li>
              <li>
                Create your verified Auth user in the Control Plane Supabase
                project, then run the first-admin bootstrap SQL in
                <code> docs/PHASE_1.md </code>
                using that exact email address.
              </li>
            </Box>

            <Button
              component={NextLink}
              href="/login"
              variant="outlined"
              sx={{ alignSelf: "flex-start" }}
            >
              Return to sign in
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
