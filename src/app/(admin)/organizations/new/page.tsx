import type { Metadata } from "next";
import NextLink from "@/components/ui/next-link";
import { Box, Breadcrumbs, Button, Stack, Typography } from "@mui/material";
import ArrowBackRounded from "@mui/icons-material/ArrowBackRounded";
import { hasLifestyleAdminConfiguration } from "@/lib/supabase/lifestyle-admin";
import { OrganizationProvisioningForm } from "@/components/organizations/organization-provisioning-form";

export const metadata: Metadata = { title: "Provision organization" };

export default function NewOrganizationPage() {
  return (
    <Stack spacing={3}>
      <Breadcrumbs>
        <NextLink href="/organizations">Organizations</NextLink>
        <Typography color="text.primary">New organization</Typography>
      </Breadcrumbs>
      <Box sx={{ display: "flex", alignItems: { xs: "flex-start", sm: "center" }, justifyContent: "space-between", gap: 2, flexWrap: "wrap" }}>
        <Box>
          <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1 }}>CUSTOMER PROVISIONING</Typography>
          <Typography variant="h4">New organization</Typography>
          <Typography color="text.secondary" sx={{ mt: 0.7 }}>Create a pre-provisioned customer workspace and prepare its CEO claim.</Typography>
        </Box>
        <Button component={NextLink} href="/organizations" variant="outlined" startIcon={<ArrowBackRounded />}>Back to directory</Button>
      </Box>
      <OrganizationProvisioningForm adapterReady={hasLifestyleAdminConfiguration()} />
    </Stack>
  );
}
