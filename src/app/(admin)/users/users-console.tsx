"use client";

import { useMemo, useState, useTransition } from "react";
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  FormControl,
  InputLabel,
  InputAdornment,
  MenuItem,
  OutlinedInput,
  Select,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import type { SelectChangeEvent } from "@mui/material/Select";
import { useRouter } from "next/navigation";
import AddRoundedIcon from "@mui/icons-material/AddRounded";
import AdminPanelSettingsRoundedIcon from "@mui/icons-material/AdminPanelSettingsRounded";
import BusinessRoundedIcon from "@mui/icons-material/BusinessRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import SecurityRoundedIcon from "@mui/icons-material/SecurityRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import { invitePlatformAdministrator, updatePlatformAdministrator } from "./actions";
import type { CustomerDirectoryUser, ExecutivePositionView, PlatformAdminView, RoleOption, UsersConsoleData } from "@/lib/data/users";

type Props = {
  data: UsersConsoleData;
  isSuperAdmin: boolean;
  currentUserId: string;
};

const statusColor = (status: string): "success" | "warning" | "error" | "default" => {
  if (status === "active" || status === "filled") return "success";
  if (status === "pending" || status === "unverified" || status === "awaiting_claim") return "warning";
  if (status === "suspended" || status === "banned" || status === "identity_missing") return "error";
  return "default";
};

function Metric({ label, value, icon }: { label: string; value: number; icon: React.ReactNode }) {
  return (
    <Card variant="outlined">
      <CardContent sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, p: 2.2 }}>
        <Box>
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Typography variant="h4" sx={{ mt: 0.5, fontWeight: 750 }}>{value}</Typography>
        </Box>
        <Box sx={{ width: 42, height: 42, borderRadius: 2, bgcolor: "#eef4f9", color: "#1f5f8f", display: "grid", placeItems: "center" }}>
          {icon}
        </Box>
      </CardContent>
    </Card>
  );
}

function Roles({ roles }: { roles: string[] }) {
  return (
    <Stack direction="row" spacing={0.6} sx={{ flexWrap: "wrap" }}>
      {roles.length ? roles.map((role) => <Chip key={role} label={role.replaceAll("_", " ").toUpperCase()} size="small" variant="outlined" />) : <Typography variant="caption" color="text.secondary">No platform role</Typography>}
    </Stack>
  );
}

function PlatformAdmins({
  admins,
  roles,
  isSuperAdmin,
  currentUserId,
  onMessage,
}: {
  admins: PlatformAdminView[];
  roles: RoleOption[];
  isSuperAdmin: boolean;
  currentUserId: string;
  onMessage: (message: string | null, error?: boolean) => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [filter,setFilter] = useState("");
  const matching = admins.filter(a=>[a.displayName,a.email,a.status,...a.roles].join(" ").toLowerCase().includes(filter.trim().toLowerCase()));
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteName, setInviteName] = useState("");
  const [inviteRoles, setInviteRoles] = useState<string[]>(["platform_admin"]);
  const assignableRoles = roles.filter((role) => ["platform_admin", "super_admin"].includes(role.code));
  const [drafts, setDrafts] = useState<Record<string, string[]>>(() =>
    Object.fromEntries(admins.map((admin) => [admin.userId, admin.roles])),
  );

  function changeDraft(userId: string, event: SelectChangeEvent<string[]>) {
    const nextValue = event.target.value;
    const selected = typeof nextValue === "string" ? nextValue.split(",") : nextValue;
    setDrafts((current) => ({ ...current, [userId]: selected }));
  }

  function submitInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onMessage(null);
    startTransition(async () => {
      const result = await invitePlatformAdministrator({
        email: inviteEmail,
        displayName: inviteName,
        roleCodes: inviteRoles,
      });
      if (!result.success) {
        onMessage(result.error, true);
        return;
      }
      onMessage(result.message);
      setInviteEmail("");
      setInviteName("");
      setInviteRoles(["platform_admin"]);
      router.refresh();
    });
  }

  function saveAdmin(admin: PlatformAdminView, nextStatus: "active" | "suspended") {
    onMessage(null);
    startTransition(async () => {
      const result = await updatePlatformAdministrator({
        userId: admin.userId,
        status: nextStatus,
        roleCodes: drafts[admin.userId] ?? admin.roles,
      });
      onMessage(result.success ? result.message : result.error, !result.success);
      if (result.success) router.refresh();
    });
  }

  return (
    <Stack spacing={2.5}>
      {isSuperAdmin ? (
        <details className="panel disclosure">
          <summary>Invite platform administrator</summary>
          <CardContent>
            <Box component="form" onSubmit={submitInvite}>
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
                <TextField label="Full name" value={inviteName} onChange={(event) => setInviteName(event.target.value)} required fullWidth slotProps={{ htmlInput: { maxLength: 100 } }} />
                <TextField label="Work email" value={inviteEmail} onChange={(event) => setInviteEmail(event.target.value)} required type="email" fullWidth slotProps={{ htmlInput: { maxLength: 254 } }} />
                <FormControl fullWidth sx={{ gridColumn: { xs: "auto", md: "1 / -1" } }}>
                  <InputLabel id="invite-role-label">Platform roles</InputLabel>
                  <Select
                    labelId="invite-role-label"
                    multiple
                    value={inviteRoles}
                    onChange={(event) => {
                      const value = event.target.value;
                      setInviteRoles(typeof value === "string" ? value.split(",") : value);
                    }}
                    input={<OutlinedInput label="Platform roles" />}
                    renderValue={(selected) => selected.map((code) => roles.find((role) => role.code === code)?.name ?? code).join(", ")}
                  >
                    {assignableRoles.map((role) => <MenuItem key={role.code} value={role.code}>{role.name} — {role.description}</MenuItem>)}
                  </Select>
                </FormControl>
              </Box>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ alignItems: { sm: "center" }, justifyContent: "space-between", mt: 2 }}>
                <Typography variant="caption" color="text.secondary">Invited admins must verify their email and set up MFA. Only platform admin and super admin roles are available.</Typography>
                <Button type="submit" variant="contained" disabled={pending || !inviteRoles.length} startIcon={<AddRoundedIcon />} sx={{ flexShrink: 0 }}>Send invitation</Button>
              </Stack>
            </Box>
          </CardContent>
        </details>
      ) : (
        <Alert severity="info">You have read access to platform administrators. Only a Super Admin can issue invitations or change administrator roles.</Alert>
      )}

      <Card variant="outlined">
        <CardContent sx={{ p: 0 }}>
          <div className="filters">
            <label>Find an administrator<input type="search" placeholder="Name, email, status or role" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
            <Button onClick={()=>setFilter("")} disabled={!filter}>Clear</Button>
          </div>
          {!matching.length && <Alert severity="info">No matching administrators.</Alert>}
          <TableContainer>
            <Table sx={{ minWidth: 1040 }}>
              <TableHead>
                <TableRow sx={{ "& th": { bgcolor: "#f8fafc", color: "text.secondary", fontWeight: 700 } }}>
                  <TableCell>Administrator</TableCell>
                  <TableCell>Account status</TableCell>
                  <TableCell>Platform roles</TableCell>
                  <TableCell>MFA</TableCell>
                  <TableCell>Email verified</TableCell>
                  <TableCell>Last sign in</TableCell>
                  {isSuperAdmin ? <TableCell align="right">Access controls</TableCell> : null}
                </TableRow>
              </TableHead>
              <TableBody>
                {matching.map((admin) => {
                  const self = admin.userId === currentUserId;
                  return (
                    <TableRow key={admin.userId} hover>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700 }}>{admin.displayName || "Platform administrator"}</Typography>
                        <Typography variant="caption" color="text.secondary">{admin.email || "No email recorded"}</Typography>
                      </TableCell>
                      <TableCell><Chip size="small" color={statusColor(admin.status)} label={admin.status.toUpperCase()} /></TableCell>
                      <TableCell sx={{ minWidth: 250 }}>
                        {isSuperAdmin && !self && admin.status !== "pending" ? (
                          <FormControl fullWidth size="small">
                            <Select
                              multiple
                              value={drafts[admin.userId] ?? admin.roles}
                              onChange={(event) => changeDraft(admin.userId, event)}
                              input={<OutlinedInput />}
                              renderValue={(selected) => selected.map((code) => roles.find((role) => role.code === code)?.name ?? code).join(", ")}
                            >
                              {assignableRoles.map((role) => <MenuItem key={role.code} value={role.code}>{role.name}</MenuItem>)}
                            </Select>
                          </FormControl>
                        ) : <Roles roles={admin.roles} />}
                      </TableCell>
                      <TableCell><Chip size="small" variant="outlined" color={admin.mfaRequired ? "success" : "warning"} label={admin.mfaRequired ? "REQUIRED" : "NOT REQUIRED"} /></TableCell>
                      <TableCell>{admin.emailConfirmedAt ? <Chip size="small" color="success" label="VERIFIED" /> : <Chip size="small" color="warning" label="PENDING" />}</TableCell>
                      <TableCell>{admin.lastSignInAt ? new Date(admin.lastSignInAt).toLocaleString("en-IN") : "Never"}</TableCell>
                      {isSuperAdmin ? (
                        <TableCell align="right" sx={{ minWidth: 170 }}>
                          {self ? <Typography variant="caption" color="text.secondary">Your account</Typography> : admin.status === "pending" ? <Typography variant="caption" color="text.secondary">Awaiting acceptance</Typography> : (
                            <Stack direction="row" spacing={0.8} sx={{ justifyContent: "flex-end" }}>
                              <Button size="small" variant="outlined" disabled={pending} onClick={() => saveAdmin(admin, admin.status === "suspended" ? "active" : "suspended")}>
                                {admin.status === "suspended" ? "Reactivate" : "Suspend"}
                              </Button>
                              <Button size="small" variant="contained" disabled={pending || !(drafts[admin.userId] ?? admin.roles).length} onClick={() => saveAdmin(admin, admin.status === "suspended" ? "suspended" : "active")}>Save</Button>
                            </Stack>
                          )}
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
                {!admins.length ? <TableRow><TableCell colSpan={isSuperAdmin ? 7 : 6} align="center" sx={{ py: 5 }}>No platform administrators found.</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Stack>
  );
}

function CustomerDirectory({
  users,
  search,
  setSearch,
}: {
  users: CustomerDirectoryUser[];
  search: string;
  setSearch: (value: string) => void;
}) {
  const [organization, setOrganization] = useState("all");
  const organizations = useMemo(() => [...new Set(users.map((user) => user.organization))].sort(), [users]);
  const filtered = users.filter((user) => {
    const haystack = [user.displayName, user.email, user.organization, user.title, ...user.roles].join(" ").toLowerCase();
    return haystack.includes(search.toLowerCase()) && (organization === "all" || user.organization === organization);
  });

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
        <TextField size="small" fullWidth value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by name, email, company or role" slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchRoundedIcon sx={{ color: "text.secondary" }} /></InputAdornment> } }} />
        <TextField select size="small" label="Organization" value={organization} onChange={(event) => setOrganization(event.target.value)} sx={{ minWidth: { sm: 220 } }}>
          <MenuItem value="all">All organizations</MenuItem>
          {organizations.map((name) => <MenuItem key={name} value={name}>{name}</MenuItem>)}
        </TextField>
      </Stack>
      <Card variant="outlined">
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table sx={{ minWidth: 980 }}>
              <TableHead>
                <TableRow sx={{ "& th": { bgcolor: "#f8fafc", color: "text.secondary", fontWeight: 700 } }}>
                  <TableCell>Customer user</TableCell>
                  <TableCell>Organization</TableCell>
                  <TableCell>Designation</TableCell>
                  <TableCell>Workspace roles</TableCell>
                  <TableCell>Membership</TableCell>
                  <TableCell>Identity</TableCell>
                  <TableCell>Last sign in</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((user) => (
                  <TableRow key={user.memberId} hover>
                    <TableCell>
                      <Typography sx={{ fontWeight: 700 }}>{user.displayName}</Typography>
                      <Typography variant="caption" color="text.secondary">{user.email || "Email not available"}</Typography>
                    </TableCell>
                    <TableCell>{user.organization}</TableCell>
                    <TableCell>{user.title}</TableCell>
                    <TableCell><Roles roles={user.roles} /></TableCell>
                    <TableCell><Chip size="small" color={statusColor(user.membershipStatus)} label={user.membershipStatus.toUpperCase()} /></TableCell>
                    <TableCell><Chip size="small" color={statusColor(user.authStatus)} variant="outlined" label={user.authStatus.replaceAll("_", " ").toUpperCase()} /></TableCell>
                    <TableCell>{user.lastSignInAt ? new Date(user.lastSignInAt).toLocaleString("en-IN") : "Never"}</TableCell>
                  </TableRow>
                ))}
                {!filtered.length ? <TableRow><TableCell colSpan={7} align="center" sx={{ py: 5 }}>No customer users match this search.</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
      <Alert severity="info">Customer users are shown in a read-only directory. Their Auth identities, memberships and permissions remain managed in their own customer workspace; this Control Plane does not create or copy customer accounts.</Alert>
    </Stack>
  );
}

function ExecutivesDirectory({
  positions,
  users,
}: {
  positions: ExecutivePositionView[];
  users: CustomerDirectoryUser[];
}) {
  const userByMember = new Map(users.map((user) => [user.memberId, user]));
  const filledCount = positions.filter((position) => position.status === "filled").length;
  const awaitingCount = positions.filter((position) => position.status === "awaiting_claim").length;
  const vacantCount = positions.filter((position) => position.status === "vacant").length;

  return (
    <Stack spacing={2}>
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3,minmax(0,1fr))" }, gap: 1.5 }}>
        <Metric label="Filled executive seats" value={filledCount} icon={<BusinessRoundedIcon />} />
        <Metric label="Awaiting CEO claim" value={awaitingCount} icon={<SecurityRoundedIcon />} />
        <Metric label="Vacant executive seats" value={vacantCount} icon={<GroupsRoundedIcon />} />
      </Box>
      <Card variant="outlined">
        <CardContent sx={{ p: 0 }}>
          <TableContainer>
            <Table sx={{ minWidth: 900 }}>
              <TableHead>
                <TableRow sx={{ "& th": { bgcolor: "#f8fafc", color: "text.secondary", fontWeight: 700 } }}>
                  <TableCell>Organization</TableCell>
                  <TableCell>Executive position</TableCell>
                  <TableCell>Assigned executive</TableCell>
                  <TableCell>Reports to</TableCell>
                  <TableCell>Position status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {positions.map((position) => {
                  const assigned = position.membershipId ? userByMember.get(position.membershipId) : undefined;
                  return (
                    <TableRow key={position.organizationId + ":" + position.roleCode} hover>
                      <TableCell>{position.organization}</TableCell>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700 }}>{position.roleName}</Typography>
                        <Typography variant="caption" color="text.secondary">{position.roleCode.toUpperCase()}</Typography>
                      </TableCell>
                      <TableCell>
                        {position.assignedName ? (
                          <>
                            <Typography sx={{ fontWeight: 650 }}>{position.assignedName}</Typography>
                            <Typography variant="caption" color="text.secondary">{position.assignedEmail ?? "Email not available"}</Typography>
                          </>
                        ) : <Typography color="text.secondary">Not assigned</Typography>}
                      </TableCell>
                      <TableCell>{assigned?.reportsTo ?? "—"}</TableCell>
                      <TableCell><Chip size="small" color={statusColor(position.status)} label={position.status.replaceAll("_", " ").toUpperCase()} /></TableCell>
                    </TableRow>
                  );
                })}
                {!positions.length ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 5 }}>No executive role definitions are configured in the connected workspaces.</TableCell></TableRow> : null}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
      <Alert severity="info">This view derives executive seats from each customer&apos;s own executive-role catalog. Vacant positions are displayed as unassigned seats, not as fabricated people. A CEO position awaiting a claim remains unassigned until the authorized CEO completes the customer-side claim flow.</Alert>
    </Stack>
  );
}

export function UsersConsole({ data, isSuperAdmin, currentUserId }: Props) {
  const [tab, setTab] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [messageIsError, setMessageIsError] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");

  function onMessage(value: string | null, error = false) {
    setMessage(value);
    setMessageIsError(error);
  }

  const executives = data.customerUsers.filter((user) => user.isExecutive).length;

  return (
    <Stack spacing={3}>
      <div className="heading">
        <div><h1>Users & executives</h1><p>Manage admin access and browse the Lifestyle directory.</p></div>
        {isSuperAdmin && <Button variant="outlined" href="/analytics">TIC member activity →</Button>}
      </div>

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(3,minmax(0,1fr))" }, gap: 2 }}>
        <Metric label="Platform administrators" value={data.admins.length} icon={<AdminPanelSettingsRoundedIcon />} />
        <Metric label="Customer workspace users" value={data.customerUsers.length} icon={<GroupsRoundedIcon />} />
        <Metric label="Customer executives" value={executives} icon={<BusinessRoundedIcon />} />
      </Box>

      {message ? <Alert severity={messageIsError ? "error" : "success"} onClose={() => onMessage(null)}>{message}</Alert> : null}
      {data.customerDirectoryError ? <Alert severity="warning">{data.customerDirectoryError}</Alert> : null}
      {!data.customerDirectoryConfigured ? <Alert severity="warning">The Lifestyle customer adapter is not configured. Platform administrator management remains available; configure the server-only Lifestyle credentials to load customer users and executives.</Alert> : null}

      <Card variant="outlined">
        <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" scrollButtons="auto">
          <Tab icon={<SecurityRoundedIcon />} iconPosition="start" label="Platform administrators" />
          <Tab icon={<GroupsRoundedIcon />} iconPosition="start" label="Customer users" />
          <Tab icon={<BusinessRoundedIcon />} iconPosition="start" label="Executives" />
        </Tabs>
        <Divider />
        <CardContent sx={{ p: { xs: 1.5, md: 3 } }}>
          {tab === 0 ? (
            <PlatformAdmins
              admins={data.admins}
              roles={data.platformRoles}
              isSuperAdmin={isSuperAdmin}
              currentUserId={currentUserId}
              onMessage={onMessage}
            />
          ) : null}
          {tab === 1 ? (
            <CustomerDirectory users={data.customerUsers} search={customerSearch} setSearch={setCustomerSearch} />
          ) : null}
          {tab === 2 ? <ExecutivesDirectory positions={data.executivePositions} users={data.customerUsers} /> : null}
        </CardContent>
      </Card>
    </Stack>
  );
}
