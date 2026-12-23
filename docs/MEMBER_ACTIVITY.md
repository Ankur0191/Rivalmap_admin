# Product analytics activation

1. In the TIC **product** Supabase project used by the demo, apply the companion testscraper---Copy migration `frontend/supabase/migrations/20261223170000_member_activity.sql`. It creates an RLS-protected segment table, a service-only visit RPC and a daily pg_cron purge. Keep the Control Plane and Lifestyle databases separate.
2. Confirm the existing Control Plane TIC mapping for each enabled customer. The project must have code `tic_rivalmap`, active lifecycle and connected status. Each active organization needs a connected mapping whose remote ID is its TIC organization UUID.
3. Set the admin server's TIC_SUPABASE_URL and TIC_SUPABASE_SERVICE_ROLE_KEY for that same project. The demo uses its existing Supabase server and auth configuration. Never expose service credentials to the client.
4. Deploy the admin and demo releases. Open Product Analytics as a super admin and check that the TIC roster loads. Each report read writes an audit event. Platform admins without super-admin rights cannot open member reports.
5. In a test member's browser, decline usage sharing first and check that no activity POST occurs. Choose Usage sharing from the profile, allow sharing, use Briefing for 20 seconds, open Competitors and a profile, then switch tabs. Check for HTTP 204 on POST /api/activity. Refresh the member report and confirm the visits and action types. Stop sharing and confirm that new segments stop after the final flush.

## Interpretation

Time is an estimate of focused use. A reload starts a new session. A hidden or blurred tab stops accumulating time, as does a full minute without input. Visits group 15-second batches. The server stamps receipt, so a reporting boundary can shift the last partial interval. Actions record intent, including scroll bursts, rather than proof of a successful business operation. Multiple devices may overlap. Offline visits can be lost. Do not use these self-reported figures as attendance or performance records.

Only current mapped members appear in analytics. A dash means there was no recorded visit in that selection. Data begins after sharing is enabled on each browser. The report only exposes the last 30 days. A daily purge removes older segments. To stop collection immediately, revoke service-role writes on the segment table and roll back the demo instrumentation. Preserve the purge until all retained data expires.

Run the report tests with Node 24 using `node --test tests/engagement.test.mjs`.
