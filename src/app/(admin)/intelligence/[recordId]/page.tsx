import type { Metadata } from "next";
import { notFound } from "next/navigation";
import NextLink from "@/components/ui/next-link";
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Stack,
  Typography,
} from "@mui/material";
import { ArrowBackRounded, OpenInNewRounded } from "@mui/icons-material";
import { requireSuperAdmin } from "@/lib/auth/require-super-admin";
import { getIntelligenceRecordById } from "@/lib/data/intelligence";

type Props = { searchParams: Promise<Record<string,string|string[]|undefined>>; params: Promise<{ recordId: string }> };

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Intelligence record" };

function pretty(value: string | null | undefined): string {
  if (!value) return "—";
  return value.replaceAll("_", " ").replace(/[-\s]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 0.35 }}>{label}</Typography>
      <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{value || "—"}</Typography>
    </Box>
  );
}

export default async function IntelligenceRecordPage({ params, searchParams }: Props) {
  await requireSuperAdmin();
  const search = await searchParams;
  const back = new URLSearchParams();
  for (const field of ["q","page","organization","pillar","category","type","status"]) {
    const value = search[field];
    if (typeof value==="string" && value) back.set(field,value);
  }
  const { recordId } = await params;
  const record = await getIntelligenceRecordById(recordId);
  if (!record) notFound();

  return (
    <Stack spacing={2.5}>
      <Box>
        <Button component={NextLink} href={"/intelligence"+(back.size ? "?"+back : "")} startIcon={<ArrowBackRounded />} sx={{ pl: 0 }}>
          Back to results
        </Button>
      </Box>

      <Box>
        <Typography variant="overline" color="primary.main" sx={{ fontWeight: 800, letterSpacing: 1 }}>
          INTELLIGENCE RECORD · READ ONLY
        </Typography>
        <Typography variant="h4" sx={{ mt: 0.3, maxWidth: 1000 }}>{record.title}</Typography>
        <Stack direction="row" spacing={0.8} sx={{ mt: 1.3, flexWrap: "wrap", rowGap: 0.8 }}>
          <Chip size="small" label={record.organizationName} color="primary" variant="outlined" />
          <Chip size="small" label={record.pillarName} variant="outlined" />
          <Chip size="small" label={pretty(record.category)} variant="outlined" />
          <Chip size="small" label={pretty(record.verificationStatus)} color={record.verificationStatus === "verified" ? "success" : "default"} variant="outlined" />
        </Stack>
      </Box>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "minmax(0,2fr) minmax(280px,1fr)" }, gap: 2 }}>
        <Stack spacing={2}>
          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2, md: 3 } }}>
              <Typography variant="h6" sx={{ fontWeight: 750, mb: 1.5 }}>Intelligence summary</Typography>
              <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.8 }}>
                {record.summary || "No summary is available for this record."}
              </Typography>
              <Divider sx={{ my: 2 }} />
              <Stack spacing={2}>
                <Field label="Why it matters" value={record.whyItMatters} />
                <Field label="Strategic implication" value={record.implication} />
                <Field label="Recommended action" value={record.recommendedAction} />
              </Stack>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2, md: 3 } }}>
              <Typography variant="h6" sx={{ fontWeight: 750, mb: 1.8 }}>Source evidence</Typography>
              {record.sourceUrl ? (
                <Stack spacing={1.2}>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>{record.sourceName || record.sourceTitle || "Source"}</Typography>
                    <Typography
                      component="a"
                      href={record.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      variant="body2"
                      sx={{ color: "primary.main", display: "inline-flex", alignItems: "center", gap: 0.5, overflowWrap: "anywhere", mt: 0.4 }}
                    >
                      {record.sourceUrl}<OpenInNewRounded sx={{ fontSize: 15, flexShrink: 0 }} />
                    </Typography>
                  </Box>
                  <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,minmax(0,1fr))" }, gap: 2 }}>
                    <Field label="Source type" value={pretty(record.sourceType)} />
                    <Field label="Source trust level" value={pretty(record.sourceTrustLevel)} />
                    <Field label="Source title" value={record.sourceTitle} />
                    <Field label="Publication date" value={dateLabel(record.sourcePublishedAt)} />
                  </Box>
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">No source URL is attached to this intelligence record.</Typography>
              )}
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2, md: 3 } }}>
              <Typography variant="h6" sx={{ fontWeight: 750, mb: 1.4 }}>Raw metadata</Typography>
              <Box
                component="pre"
                sx={{
                  m: 0,
                  p: 1.6,
                  borderRadius: 1.5,
                  bgcolor: "action.hover",
                  fontSize: 12,
                  lineHeight: 1.65,
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  maxHeight: 440,
                  overflow: "auto",
                }}
              >
                {JSON.stringify(record.metadata, null, 2)}
              </Box>
            </CardContent>
          </Card>
        </Stack>

        <Stack spacing={2}>
          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
              <Typography variant="h6" sx={{ fontWeight: 750, mb: 1.8 }}>Record attributes</Typography>
              <Stack spacing={1.7}>
                <Field label="Organisation" value={record.organizationName} />
                <Field label="Competitor / entity" value={record.competitorName} />
                <Field label="Pillar" value={record.pillarName} />
                <Field label="Category" value={pretty(record.category)} />
                <Field label="Record type" value={pretty(record.itemType)} />
                <Field label="Severity" value={pretty(record.severity)} />
                <Field label="Verification status" value={pretty(record.verificationStatus)} />
                <Field label="Confidence" value={record.confidence === null ? null : Math.round(record.confidence * 100) + "%"} />
                <Field label="Geography" value={record.geography} />
                <Field label="Business line" value={record.businessLine} />
                <Field label="Function area" value={record.functionArea} />
              </Stack>
            </CardContent>
          </Card>

          <Card variant="outlined">
            <CardContent sx={{ p: { xs: 2, md: 2.5 } }}>
              <Typography variant="h6" sx={{ fontWeight: 750, mb: 1.8 }}>Record history</Typography>
              <Stack spacing={1.7}>
                <Field label="Event date" value={dateLabel(record.eventDate)} />
                <Field label="Source published" value={dateLabel(record.sourcePublishedAt)} />
                <Field label="Detected" value={dateLabel(record.detectedAt)} />
                <Field label="Created" value={dateLabel(record.createdAt)} />
                <Field label="Last updated" value={dateLabel(record.updatedAt)} />
                <Field label="Record key" value={record.recordKey} />
                <Field label="Record ID" value={record.id} />
              </Stack>
            </CardContent>
          </Card>
        </Stack>
      </Box>
    </Stack>
  );
}
