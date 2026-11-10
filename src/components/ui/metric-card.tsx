import type { ReactNode } from "react";
import { Card, CardContent, Stack, Typography } from "@mui/material";

export function MetricCard({
  label,
  value,
  helper,
  icon,
}: {
  label: string;
  value: string;
  helper: string;
  icon: ReactNode;
}) {
  return (
    <Card>
      <CardContent sx={{ p: 2.4 }}>
        <Stack
          direction="row"
          spacing={2}
          sx={{
            alignItems: "flex-start",
            justifyContent: "space-between",
          }}
        >
          <Stack spacing={1}>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ fontWeight: 600 }}
            >
              {label}
            </Typography>
            <Typography variant="h4" sx={{ fontVariantNumeric: "tabular-nums" }}>
              {value}
            </Typography>
            <Typography variant="caption" color="text.secondary">
              {helper}
            </Typography>
          </Stack>
          <Stack
            sx={{
              width: 42,
              height: 42,
              borderRadius: 2.5,
              bgcolor: "#edf4fa",
              color: "primary.main",
              display: "grid",
              placeItems: "center",
            }}
          >
            {icon}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
