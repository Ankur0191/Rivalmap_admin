import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import { Box, Button, Stack, Typography } from "@mui/material";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import { hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";
import { OrganizationProvisioningForm } from "@/components/organizations/organization-provisioning-form";

export const metadata: Metadata = { title: "Provision organization" };

export default function NewOrganizationPage() {
  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="h4">New organization</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7 }}>Set up the workspace and prepare a claim code for its CEO.</Typography>
        </Box>
        <Button component={NextLink} href="/organizations" variant="outlined" startIcon={<ArrowBackRounded />}>Back to directory</Button>
      </Box>
      <OrganizationProvisioningForm adapterReady={hasLifestyleAdminConfiguration()} />
    </Stack>
  );
}
