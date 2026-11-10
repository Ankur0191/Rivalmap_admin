import type { Metadata } from "next";
import {
  Box,
  Card,
  CardContent,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import {
  createControlPlaneAdminClient,
  hasControlPlaneConfiguration,
} from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Audit Logs" };

type AuditEvent = {
  id: string;
  action: string;
  actor_user_id: string | null;
  target_type: string | null;
  target_id: string | null;
  summary: string | null;
  created_at: string;
};

export default async function AuditPage() {
  let events: AuditEvent[] = [];

  if (hasControlPlaneConfiguration()) {
    try {
      const db = createControlPlaneAdminClient();
      const result = await db
        .from("admin_audit_events")
        .select(
          "id,action,actor_user_id,target_type,target_id,summary,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(50);

      if (!result.error) {
        events = result.data ?? [];
      }
    } catch {
      events = [];
    }
  }

  return (
    <Stack spacing={3}>
      <Box>
        <Typography
          variant="overline"
          color="primary.main"
          sx={{ fontWeight: 800, letterSpacing: 1 }}
        >
          OBSERVABILITY
        </Typography>
        <Typography variant="h4">Audit Logs</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.7 }}>
          Platform-wide administrative activity and change history.
        </Typography>
      </Box>

      <Card>
        <CardContent sx={{ p: 0 }}>
          {events.length > 0 ? (
            <Box sx={{ overflowX: "auto" }}>
              <Table sx={{ minWidth: 760 }}>
                <TableHead>
                  <TableRow
                    sx={{
                      "& th": {
                        bgcolor: "#f8fafc",
                        color: "text.secondary",
                        fontWeight: 700,
                      },
                    }}
                  >
                    <TableCell>Time</TableCell>
                    <TableCell>Action</TableCell>
                    <TableCell>Actor user ID</TableCell>
                    <TableCell>Target</TableCell>
                    <TableCell>Summary</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {events.map((event) => (
                    <TableRow key={event.id}>
                      <TableCell>
                        {new Date(event.created_at).toLocaleString("en-IN")}
                      </TableCell>
                      <TableCell>
                        <strong>{event.action}</strong>
                      </TableCell>
                      <TableCell>{event.actor_user_id ?? "System"}</TableCell>
                      <TableCell>
                        {event.target_type ?? "—"} {event.target_id ?? ""}
                      </TableCell>
                      <TableCell>{event.summary ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          ) : (
            <Box sx={{ p: 4, textAlign: "center" }}>
              <Typography sx={{ fontWeight: 700 }}>
                No audit events to display
              </Typography>
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.7 }}
              >
                Audit events will appear once the Control Plane is connected
                and administrative actions are enabled.
              </Typography>
            </Box>
          )}
        </CardContent>
      </Card>
    </Stack>
  );
}
