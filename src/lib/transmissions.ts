export function getVideoLink(value: string) {
  if (value.length > 2048 || !/^https:\/\/[^\s]+$/.test(value)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function getVideoEmbedUrl(value: string) {
  const link = getVideoLink(value);
  if (!link) return null;
  try {
    const url = new URL(link);
    if (["loom.com", "www.loom.com"].includes(url.hostname)) {
      const id = url.pathname.match(/^\/(?:share|embed)\/([a-f0-9]{32})\/?$/i)?.[1];
      return id ? `https://www.loom.com/embed/${id}` : null;
    }
    if (url.hostname === "drive.google.com") {
      const id =
        url.pathname.match(/^\/file\/d\/([\w-]+)(?:\/|$)/)?.[1] ?? url.searchParams.get("id");
      if (!id || !/^[\w-]+$/.test(id)) return null;
      const embed = new URL(`https://drive.google.com/file/d/${id}/preview`);
      const resourceKey = url.searchParams.get("resourcekey");
      if (resourceKey) embed.searchParams.set("resourcekey", resourceKey);
      return embed.href;
    }
    return null;
  } catch {
    return null;
  }
}

export function getResponseReleaseTime(revealedAt: string) {
  return new Date(new Date(revealedAt).getTime() + 24 * 60 * 60 * 1000);
}
