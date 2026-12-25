# Return transmissions and Slack delivery handoff

## Follow-up: non-Loom video links

If the original feature is already deployed, apply only the new
[`202612250001_return_video_links.sql`](migrations/202612250001_return_video_links.sql)
migration for this update, then publish the updated frontend. It removes the old
Loom-only database restriction. Loom and Google Drive links embed; other HTTPS video
links open externally. Clipchamp exports can be uploaded to Google Drive. Existing
reply permissions, release timing, and Slack secrets are unchanged. Verify saving,
reloading, recipient playback, and a released Slack delivery with the new links.

## Resolved deployment inputs

- Existing Supabase project reference: `qqjwfquxizbiesfcbvab`
- MeowMeow Auth UUID: `ed2e3933-d02e-43c3-99ad-b766343613a7`
- Meow Auth UUID: `f0c73848-a68d-4133-b108-bced2cdafe49`
- Full frontend URL: `https://rrrenai.github.io/florMinConfessions/`

The Slack webhook was supplied outside this file. It must be treated as a secret and
entered only in Supabase Edge Function secrets. Before deployment, revoke/replace the
webhook if it was shared anywhere that can be viewed by unintended people.

## Current status

The branch implements the return-transmission form, saved Loom link, optional Spotify
track and pasted transcript, delayed recipient access, and a scheduled Slack worker.
Deployment to the existing Supabase project and live acceptance testing remain pending.
No separate Supabase project is required.

The contributor reports that the Slack app and replacement incoming webhook have been
created. The webhook is private and must be supplied separately through secrets, never
through this document, a PR, or Git. Local mock preview does not verify the database,
authentication policies, external embeds, or Slack delivery.

## People and access needed

| Responsibility | Access needed |
| --- | --- |
| Database migration, account pairing, worker and scheduler deployment | Existing Supabase project administrator or a member with the required permissions |
| Supply the channel webhook and verify received messages | Slack app/workspace owner |
| Publish the updated frontend | Maintainer with access to the original repository and its GitHub Pages deployment |
| Verify both account experiences | Both participants, plus an unrelated test account for access checks |

## Settings to fill in

| Setting | Required value | Destination |
| --- | --- | --- |
| `PROJECT_REF` | Existing Supabase project reference | CLI deployment arguments |
| `DANIEL_AUTH_UUID` | Reply author's actual Auth user ID; verify against existing entry ownership | Account pairing SQL |
| `HER_AUTH_UUID` | Recipient's actual Auth user ID | Account pairing SQL |
| `VITE_SUPABASE_URL` | Existing project URL | Production repository Actions variable; local frontend environment if testing live locally |
| `VITE_SUPABASE_ANON_KEY` | Existing project's public anon key | Same frontend configuration; never substitute the service-role key |
| `SLACK_WEBHOOK_URL` | New private incoming webhook for the chosen channel | Edge Function secrets |
| `FMC_SITE_URL` | Full deployed website base URL, including `/florMinConfessions/` | Edge Function secrets |
| `RETURN_DELIVERY_SECRET` | Random secret of at least 32 characters, replacing the stub | Edge Function secrets |
| `fmc_project_url` | `https://PROJECT_REF.supabase.co`, without a trailing slash | Supabase Vault |
| `fmc_return_delivery_secret` | Exactly the same value as `RETURN_DELIVERY_SECRET` | Supabase Vault |

Supabase automatically supplies `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the
deployed worker. Do not collect these from the maintainer or expose them in Vite.
Existing working frontend variables do not need replacing.

## Deployment order

1. Inspect the existing schema and policies before applying migrations. Confirm the
   original policy name matches the first migration and whether either migration has
   already been applied. These migrations are intended to run once; do not rerun
   `schema.sql` against the existing database.
2. Confirm which account owns `daily_entries.owner_id`. The current implementation
   allows that account to write replies, and its paired partner to read them after
   release. If this is not Daniel's account, resolve the role mapping before deployment.
3. Apply [the return-transmission migration](migrations/202612130001_return_transmissions.sql).
4. Create whichever participant Auth account is missing, then pair their real UUIDs
   using the SQL in [the setup guide](RETURN_TRANSMISSIONS.md#connect-the-real-accounts).
5. Apply [the Slack delivery migration](migrations/202612130002_slack_delivery.sql).
6. Fill in the three settings from [the example](functions/.env.example) in an ignored
   local `supabase/functions/.env.delivery`, or enter them directly into the project's
   Edge Function secrets. Authenticate the Supabase CLI if using the commands below.
7. Upload the settings and deploy the worker from the repository root:

   ```sh
   supabase secrets set --env-file supabase/functions/.env.delivery --project-ref YOUR_PROJECT_REF
   supabase functions deploy deliver-return-transmissions --project-ref YOUR_PROJECT_REF --no-verify-jwt
   ```

   Replace `YOUR_PROJECT_REF`. JWT verification is disabled because the worker checks
   its own `Authorization: Bearer RETURN_DELIVERY_SECRET` header. Do not deploy with
   the placeholder secret.
8. Publish the frontend through the production repository after checking its Actions
   variables. The GitHub Pages workflow publishes only the frontend; it does not run
   SQL migrations, upload function secrets, or deploy the worker.
9. Enable Cron (`pg_cron`), `pg_net`, and Vault in the existing Supabase project. Create
   the two named Vault secrets above; the delivery secret must match the function's.
10. Verify the destination channel and review existing released replies. Enable
    [the scheduler](setup/schedule-return-transmissions.sql) **last**, in the SQL editor.
    It invokes the worker once per minute and will send already-released, undelivered
    replies as well as future ones. The script includes inspection and pause commands.

## Required live checks

- [ ] Both participant accounts can load a revealed original entry.
- [ ] The author can save and edit a Loom link, song, and pasted transcript, then reload
      and retrieve the saved values. Failed saves preserve form edits.
- [ ] The recipient cannot retrieve the reply through the API before release, or write
      replies or change pairings.
- [ ] The recipient can retrieve the reply at original `revealed_at` plus 24 hours.
      Check the final date, a late submission, and the displayed local release time.
- [ ] An unrelated authenticated account cannot read entries, replies, or pairings.
- [ ] Loom playback works for the recipient and Spotify embeds load where supplied.
- [ ] The worker rejects missing/wrong authorization and sends no unreleased replies.
- [ ] A released reply reaches the intended Slack channel with links and transcript.
      Check empty and long transcripts and text resembling channel mentions.
- [ ] A repeat worker run does not repost a successful delivery.
- [ ] A failed webhook retries after the ten-minute lease expires.
- [ ] Cron invocation results and worker logs confirm successful scheduled delivery.

## Remaining blockers and behavior limits

The immediate blocker is access to the existing Supabase project or deployment by its
maintainer. Production publication and the live checks above are also outstanding.
Slack webhook creation is reported complete; message delivery is not yet verified.

Replies release 24 hours after the original entry's reveal time, even for the final
date. Late replies are immediately eligible. The website's successful-save message
does not confirm Slack delivery; Slack runs separately on the scheduler.

After a successful Slack post, edits remain visible on the website but do not update
or resend that Slack message. A crash after Slack accepts a post but before the worker
records success can produce a duplicate on retry. Slack delivery is therefore not
guaranteed to be exactly once.

Loom must allow embedding and recipient access. Anyone with a directly accessible
Loom URL may be able to watch before the website releases the reply. Transcript
extraction is manual: this feature posts pasted text, not an automatically fetched
Loom transcript.

Never commit `supabase/functions/.env.delivery`. The example settings, SQL setup
script, worker, migrations, and documentation are the shareable repository files.
