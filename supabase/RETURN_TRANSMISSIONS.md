# Return transmissions setup

For deployment ownership, all pending settings, blockers, and live acceptance checks,
see [the deployment handoff](HANDOFF.md).

## Update: video links beyond Loom

For existing deployments, apply `migrations/202612250001_return_video_links.sql`
once in the Supabase SQL editor before publishing the updated frontend. It replaces
the Loom-only URL constraint with an HTTPS URL constraint; existing replies and
access policies remain unchanged. New projects must apply this after the first two
migrations too. Do not rerun the original migrations on an existing deployment.

The reply form accepts HTTPS video links. Loom and Google Drive file links embed
inline, with an external link available if playback fails. Other hosts (including
OneDrive or a shareable Clipchamp video page) open in a new tab rather than being
loaded into an arbitrary iframe. A valid URL does not guarantee the destination is
a playable video; check sharing permissions from the recipient's account.

For Clipchamp, export the finished video, upload it to Google Drive, grant the
recipient access, and paste the Drive file link and transcript into the reply.
Slack already sends the stored link and pasted transcript; no worker redeployment
or secret changes are required for this update.

Acceptance checks: save/reload a Drive link, an existing Loom link, and another HTTPS
host; verify inline vs external playback and recipient access. Confirm HTTP and
script URLs are rejected and verify release timing still applies.

## Local mock preview (no credentials)

Run `npm run dev -- --port 5173` from the repository folder, then open
`http://localhost:5173/?preview=1#/date/dec-13`.

Use the preview toolbar to switch between author and recipient, view a delivered or queued
sample, and advance the clock by 24 hours. Replies can be edited and saved in memory;
reloading resets them. Videos and songs use placeholders. Preview mode creates no
Supabase client and sends no Slack messages. It is available only in the development
server; the query parameter cannot activate it in a production build.

## Connect the real accounts

1. Create a separate Supabase Auth user for her (Dashboard → Authentication → Users).
2. Apply `migrations/202612130001_return_transmissions.sql` to the existing database in the SQL editor. Do not rerun the original schema on an existing database.
3. Link accounts using their Auth user UUIDs. The owner is Daniel's existing account, which currently owns the daily entries:

   ```sql
   insert into public.transmission_partners(owner_id, partner_id)
   values ('DANIEL_AUTH_UUID', 'HER_AUTH_UUID');
   ```

Both accounts can read revealed original entries. Only the entry owner can create/edit the reply. The partner can retrieve it only at `revealed_at + interval '24 hours'`. This includes the last day; late submissions are immediately visible. Reply edits remain allowed after release. Loom's own link permissions apply independently of the website's release rules.

## Slack delivery

### Placeholder settings (fill in when project access is available)

No new Supabase project is needed. All deployment steps below target the existing
app's project. The checked-in values are stubs; nothing has been deployed or enabled.

| Setting | Fill in later | Where it goes |
| --- | --- | --- |
| `PROJECT_REF` | Existing Supabase project reference from its dashboard URL | CLI `--project-ref` argument |
| `SLACK_WEBHOOK_URL` | Incoming webhook URL for the shared channel | Edge Function secrets only |
| `FMC_SITE_URL` | Full deployed app base URL, including `/florMinConfessions/` | Edge Function secrets |
| `RETURN_DELIVERY_SECRET` | Generate a random secret of at least 32 characters | Edge Function secrets |
| `fmc_project_url` | `https://PROJECT_REF.supabase.co` | Supabase Vault |
| `fmc_return_delivery_secret` | Exactly the same value as `RETURN_DELIVERY_SECRET` | Supabase Vault |
| `DANIEL_AUTH_UUID`, `HER_AUTH_UUID` | Existing project's two Auth user IDs | Account pairing SQL above, if not already paired |

Copy `functions/.env.example` to `functions/.env.delivery` and replace all three
values there. The copy is ignored by Git. Generate the delivery secret with a password
manager; the stub is only a placeholder, never a production credential. Supabase
provides `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` automatically in the deployed
function; do not add those to the frontend or copy them from the maintainer.

After the migrations below have been applied, an authenticated Supabase CLI can
upload the settings and deploy without linking or pushing the entire database:

```sh
supabase secrets set --env-file supabase/functions/.env.delivery --project-ref YOUR_PROJECT_REF
supabase functions deploy deliver-return-transmissions --project-ref YOUR_PROJECT_REF --no-verify-jwt
```

For the scheduler, enable Cron (`pg_cron`), `pg_net`, and Vault in the existing
project, then create the two Vault secrets listed above. Run
`setup/schedule-return-transmissions.sql` in its SQL editor **last**. It checks for
missing/stub scheduler settings before enabling the named once-per-minute job.
Re-running the script updates that job. The script includes inspection and pause
commands. The Vault secret and Edge Function secret must match exactly.

Enabling the job sends any already-released, undelivered replies as well as future
ones. Verify the destination channel and review the pending replies before enabling.
Live Slack delivery and database permissions still need the acceptance checks below.

### Deployment checklist

1. Create an incoming webhook for your shared Slack channel.
2. Apply `migrations/202612130002_slack_delivery.sql` after the first migration.
3. Set Edge Function secrets `SLACK_WEBHOOK_URL`, `FMC_SITE_URL` (the full deployed app base URL), and `RETURN_DELIVERY_SECRET` (a long random secret). Do not use `VITE_` variables for secrets. Supabase supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to Edge Functions.
4. Deploy `deliver-return-transmissions` with JWT verification disabled, since the function validates its own dedicated bearer secret:

   ```sh
   supabase functions deploy deliver-return-transmissions --no-verify-jwt
   ```

5. Use Supabase Cron or another server scheduler to POST to `https://PROJECT_REF.supabase.co/functions/v1/deliver-return-transmissions` once per minute with `Authorization: Bearer RETURN_DELIVERY_SECRET`. Store the header secret in the scheduler's secret store (Vault if using Supabase Cron).

Delivery runs at the first scheduler tick after release, even when nobody has the site open. It sends the Loom link, optional song, and pasted transcript once; subsequent edits do not repost. Failed deliveries retry after ten minutes. A crash after Slack accepts a message but before the database records success can cause a duplicate. Existing released replies will also be delivered when the scheduler is enabled.

## Manual acceptance checks

- With two accounts paired, confirm both can load a revealed date at the same URL.
- As Daniel, save a valid Loom link, Spotify track, and transcript; reload and verify the saved preview.
- Before release, confirm her account cannot retrieve the response through the REST API, and cannot insert/update responses or change pairings.
- After release, confirm the same response is visible to her. Test the final date and a late submission too.
- Confirm an unrelated third account cannot retrieve entries, replies, or pairings.
- Run the Slack worker before and after release; confirm only due replies post, a repeat run does not repost, and transcript text does not trigger channel mentions.
- Simulate failed saves and verify edits stay in the form. Simulate a failed webhook and verify retry after lease expiry.

Database policies and the worker require validation against your Supabase project before production use.

