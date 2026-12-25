import { useEffect, useState, type FormEvent } from "react";
import { supabase, type DailyEntry, type DailyResponse } from "./lib/supabase";
import { getVideoLink, getVideoEmbedUrl, getResponseReleaseTime } from "./lib/transmissions";
import PreviewMedia from "./PreviewMedia";

const card =
  "rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-6 shadow-[0_18px_55px_rgba(5,0,14,.28)]";
const field =
  "mt-2 block w-full rounded-lg border border-violet-200/20 bg-[#0b0315] p-3 text-white outline-none focus:border-cyan-100/60";

export default function ReturnTransmission({
  entry,
  userId,
  getSpotifyTrackId,
  preview,
}: {
  entry: DailyEntry;
  userId: string;
  getSpotifyTrackId: (url: string) => string | null;
  preview?: {
    now: number;
    response: DailyResponse | null;
    onSave: (response: DailyResponse) => void;
  };
}) {
  const [response, setResponse] = useState<DailyResponse | null>(null);
  const [video, setVideo] = useState("");
  const [song, setSong] = useState("");
  const [transcript, setTranscript] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [clock, setNow] = useState(Date.now());
  const now = preview?.now ?? clock;
  const isAuthor = entry.owner_id === userId;
  const release = getResponseReleaseTime(entry.revealed_at);
  const released = now >= release.getTime();
  const releaseLabel = release.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

  useEffect(() => {
    if (preview) {
      setResponse(preview.response);
      setLoading(false);
      return;
    }
    const client = supabase;
    if (!client) return;
    let active = true;
    const load = async () => {
      try {
        const { data, error: failure } = await client
          .from("daily_responses")
          .select("date_slug, video_url, spotify_url, transcript")
          .eq("date_slug", entry.date_slug)
          .maybeSingle();
        if (!active) return;
        if (failure) throw failure;
        setResponse(data);
        setError(null);
      } catch (failure) {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Could not load the return transmission. Please reload to retry.",
          );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    const timer = window.setInterval(() => {
      setNow(Date.now());
      // Authors keep local edits; recipients pick up newly released replies.
      if (!isAuthor) void load();
    }, 15_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [entry.date_slug, isAuthor, preview?.response, preview?.now]);

  const beginEditing = () => {
    setVideo(response?.video_url ?? "");
    setSong(response?.spotify_url ?? "");
    setTranscript(response?.transcript ?? "");
    setNotice("");
    setEditing(true);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if ((!preview && !supabase) || saving) return;
    if (!getVideoLink(video.trim()) || (song.trim() && !getSpotifyTrackId(song.trim()))) {
      setError("Use an HTTPS video link and, optionally, a Spotify track link.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const draft: DailyResponse = {
        date_slug: entry.date_slug,
        video_url: video.trim(),
        spotify_url: song.trim() || null,
        transcript: transcript.trim(),
      };
      if (preview) {
        preview.onSave(draft);
        setResponse(draft);
        setEditing(false);
        setNotice("Saved in this preview only. Reloading resets the samples; nothing was sent.");
        return;
      }
      const { data, error: failure } = await supabase!
        .from("daily_responses")
        .upsert({
          date_slug: entry.date_slug,
          video_url: video.trim(),
          spotify_url: song.trim() || null,
          transcript: transcript.trim(),
        })
        .select("date_slug, video_url, spotify_url, transcript")
        .single();
      if (failure) throw failure;
      setResponse(data);
      setEditing(false);
      setNotice(
        Date.now() >= release.getTime()
          ? "Return transmission saved. Slack delivery runs separately on the scheduler."
          : "Return transmission queued. It will save the reply and Slack delivery will run separately after release.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not save. Your edits are still here; please retry.",
      );
    } finally {
      setSaving(false);
    }
  };

  const videoLink = response ? getVideoLink(response.video_url) : null;
  const embed = response ? getVideoEmbedUrl(response.video_url) : null;
  const track = response?.spotify_url ? getSpotifyTrackId(response.spotify_url) : null;

  return (
    <section className="mt-10 border-t border-violet-200/15 pt-8" aria-labelledby="return-title">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 id="return-title" className="text-xl font-light tracking-wide">
            Return transmission
          </h2>
          <p className="mt-2 text-sm text-violet-100/60">
            {released ? "Reply window is open." : `Arrives ${releaseLabel}.`}
            {isAuthor && !released ? " Only you can preview your reply until then." : ""}
          </p>
        </div>
        {isAuthor && !loading && !editing && !error && (
          <button
            type="button"
            onClick={beginEditing}
            className="rounded-full border border-cyan-100/40 px-5 py-2 text-sm text-cyan-100"
          >
            {response ? "Edit return transmission" : "Send a return transmission"}
          </button>
        )}
      </div>
      {loading && (
        <p role="status" className="text-sm text-violet-100/60">
          Checking for a return signal…
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-rose-200">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="mb-4 text-sm text-cyan-100">
          {notice}
        </p>
      )}
      {editing && (
        <form onSubmit={save} className={`${card} mb-5 space-y-5`}>
          <label className="block text-sm text-violet-100/75">
            Video link
            <input
              disabled={saving}
              className={field}
              type="url"
              required
              maxLength={2048}
              value={video}
              onChange={(e) => setVideo(e.target.value)}
              placeholder="https://drive.google.com/file/d/.../view"
            />
          </label>
          <label className="block text-sm text-violet-100/75">
            Response song · optional
            <input
              disabled={saving}
              className={field}
              type="url"
              maxLength={2048}
              value={song}
              onChange={(e) => setSong(e.target.value)}
              placeholder="https://open.spotify.com/track/…"
            />
          </label>
          <label className="block text-sm text-violet-100/75">
            Transcript · optional
            <textarea
              disabled={saving}
              className={field}
              rows={6}
              maxLength={50000}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Paste your video transcript here"
            />
          </label>
          <p className="text-xs leading-5 text-violet-100/50">
            Upload your Clipchamp export to Google Drive and paste its share link, or use another
            HTTPS video link. Loom and Google Drive videos play here; other hosts open in a new tab.
            Give your recipient access. Anyone with its direct link may be able to watch before this
            page releases it.
          </p>
          <div className="flex gap-4">
            <button
              disabled={saving}
              className="rounded-full bg-cyan-100 px-5 py-2 text-sm text-[#140322] disabled:opacity-50"
            >
              {saving ? "Saving…" : released ? "Save and deliver" : "Queue transmission"}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                setEditing(false);
                setError(null);
              }}
              className="text-sm text-violet-100/65"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {!loading && !error && !response && !editing && (
        <p className={`${card} text-sm text-violet-100/60`}>
          {released ? "No return transmission yet." : "Waiting for the return signal."}
        </p>
      )}
      {response && (isAuthor || released) && (
        <div className="grid gap-4 lg:grid-cols-[1.65fr_1fr]">
          <article className="overflow-hidden rounded-2xl border border-violet-200/20 bg-violet-200/[0.04] p-3 shadow-[0_24px_80px_rgba(5,0,14,.4)] backdrop-blur-sm">
            {preview ? (
              <PreviewMedia kind="video" title="Your return video" />
            ) : (
              <>
                {embed && (
                  <iframe
                    className="aspect-video w-full rounded-xl bg-[#090111]"
                    src={embed}
                    title="Return transmission video"
                    allow="fullscreen; picture-in-picture"
                    allowFullScreen
                    loading="lazy"
                  />
                )}
                {videoLink ? (
                  <a
                    href={videoLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 block rounded-lg border border-cyan-100/30 px-4 py-3 text-center text-sm text-cyan-100 underline underline-offset-4"
                  >
                    {embed ? "Open video in a new tab" : "Open video"}
                  </a>
                ) : (
                  <p className="p-5 text-sm text-rose-200">
                    This video link is invalid. Please edit the reply.
                  </p>
                )}
              </>
            )}
          </article>
          <div className="grid content-start gap-4">
            <article className={card}>
              <p className="text-[0.65rem] uppercase tracking-[0.22em] text-white/45">Listen</p>
              {preview ? (
                <PreviewMedia
                  kind="song"
                  title={
                    response.spotify_url ? "Your selected response song" : "Your response song"
                  }
                />
              ) : track ? (
                <iframe
                  className="mt-5 w-full rounded-xl border-0"
                  title="Response song on Spotify"
                  src={`https://open.spotify.com/embed/track/${track}`}
                  height="152"
                  allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                  loading="lazy"
                />
              ) : (
                <p className="mt-5 text-sm text-white/45">No response song added.</p>
              )}
            </article>
            {response.transcript && (
              <article className={card}>
                <h3 className="text-[0.65rem] uppercase tracking-[0.22em] text-white/45">
                  Transcript
                </h3>
                <p className="mt-5 whitespace-pre-wrap break-words text-sm leading-7 text-violet-100/75">
                  {response.transcript}
                </p>
              </article>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
