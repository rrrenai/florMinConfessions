-- Apply after the existing return-transmission migrations, before publishing the new form.
-- Existing Loom replies remain valid. Permissions and release timing are unchanged.
begin;

alter table public.daily_responses
  drop constraint daily_responses_video_url_check;

alter table public.daily_responses
  add constraint daily_responses_video_url_check check (
    length(video_url) <= 2048
    and video_url ~ '^https://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'
  );

commit;
