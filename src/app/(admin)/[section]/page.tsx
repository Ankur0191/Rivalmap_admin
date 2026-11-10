import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Card, CardContent, Stack, Typography } from "@mui/material";

const modules: Record<string, { title: string; eyebrow: string; description: string; phase: string }> = {
  users: { title: "Users & Executives", eyebrow: "CONTROL", description: "Platform administrators and customer identities across project workspaces.", phase: "Phase 2" },
  intelligence: { title: "Intelligence Explorer", eyebrow: "CONTROL", description: "Inspect organization intelligence, the 11 pillars and supporting evidence.", phase: "Phase 4" },
  editorial: { title: "Editorial & Reviews", eyebrow: "CONTROL", description: "Selective review policies, news verification and publication control.", phase: "Phase 5" },
  analytics: { title: "Product Analytics", eyebrow: "OBSERVABILITY", description: "Screen engagement, component interactions, funnels and customer journeys.", phase: "Phase 6" },
  settings: { title: "Platform Settings", eyebrow: "PLATFORM", description: "Control Plane configuration and administrator security settings.", phase: "Phase 1" },
};

type Props = { params: Promise<{ section: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { section } = await params;
  return { title: modules[section]?.title ?? "Module" };
}

export default async function ModulePage({ params }: Props) {
  const { section } = await params;
  const module = modules[section];
  if (!module) notFound();

  return (
    <Stack spacing={2.5}>
      <div>
        <Typography
          variant="overline"
          color="primary.main"
          sx={{ fontWeight: 800, letterSpacing: 1 }}
        >
          {module.eyebrow}
        </Typography>
        <Typography variant="h4">{module.title}</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.7 }}>
          {module.description}
        </Typography>
      </div>
      <Card>
        <CardContent sx={{ p: 3 }}>
          <Typography sx={{ fontWeight: 750 }}>
            {module.title} is scheduled for {module.phase}.
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.7 }}>
            This navigation destination is reserved in the Phase 1 shell. The
            feature will be enabled when its project adapters, authorization
            rules and acceptance tests are implemented.
          </Typography>
        </CardContent>
      </Card>
    </Stack>
  );
}
