import type { Metadata } from "next";
import { Card, CardContent, Stack, Typography } from "@mui/material";

export const metadata: Metadata = { title: "Organizations" };

export default function OrganizationsPage() {
  return (
    <Stack spacing={2.5}>
      <div>
        <Typography
          variant="overline"
          color="primary.main"
          sx={{ fontWeight: 800 }}
        >
          PLATFORM
        </Typography>
        <Typography variant="h4">Organizations</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.7 }}>
          Global organization directory and cross-project workspace mappings.
        </Typography>
      </div>
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography sx={{ fontWeight: 750 }}>
            Organization management is scheduled for Phase 2.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.7 }}>
            The control-plane schema establishes the global organization and
            project-connection model. Creation, provisioning, CEO invitations
            and workspace lifecycle controls will be enabled in the next phase.
          </Typography>
        </CardContent>
      </Card>
    </Stack>
  );
}
