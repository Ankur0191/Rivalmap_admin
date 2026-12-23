import { Skeleton, Stack } from "@mui/material";

export default function Loading() {
  return <Stack role="status" aria-label="Loading page" spacing={2}>
    {[32,96,320].map(height=><Skeleton key={height} variant="rounded" height={height} width={height===32 ? "32%" : "100%"}/>)}
  </Stack>;
}
