// Keeps Roblox and Discord profile pictures loading (run by cron-lifecycle-emails
// every 6 hours). Roblox headshot links expire after 30 days, so every Roblox
// account gets a fresh one from the Thumbnails API. A Discord link dies when the
// user changes their picture: take the newer link Supabase saved at their last
// Discord sign-in, or clear a dead one so the site shows their initials.
// Pictures uploaded to our own CDN are never selected (avatar_refresh_candidates).

const ROBLOX_HOST = /^https:\/\/([a-z0-9-]+\.)?(rbxcdn|roblox)\.com\//i;
const DISCORD_HOST = /^https:\/\/cdn\.discordapp\.com\//i;

type Row = { id: string; roblox_id: string | null; discord_id: string | null; avatar_url: string | null; meta_avatar: string | null };

async function loads(url: string): Promise<boolean | null> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    if (res.ok) return true;
    return res.status === 404 || res.status === 403 || res.status === 410 ? false : null;
  } catch (_e) {
    return null;
  }
}

// deno-lint-ignore no-explicit-any
async function save(admin: any, row: Row, next: string | null): Promise<boolean> {
  let q = admin.from("profiles").update({ avatar_url: next, updated_at: new Date().toISOString() }).eq("id", row.id);
  q = row.avatar_url ? q.eq("avatar_url", row.avatar_url) : q.is("avatar_url", null);
  const { error } = await q;
  if (error) console.error("[avatars] save failed", row.id, error.message);
  return !error;
}

// deno-lint-ignore no-explicit-any
export async function refreshAvatars(admin: any) {
  const { data, error } = await admin.rpc("avatar_refresh_candidates");
  if (error) throw error;
  const rows = (data || []) as Row[];
  const out = { roblox: 0, discord: 0, cleared: 0, checked: rows.length };

  const rb = rows.filter((r) => r.roblox_id && (!r.avatar_url || ROBLOX_HOST.test(r.avatar_url)));
  for (let i = 0; i < rb.length; i += 100) {
    const batch = rb.slice(i, i + 100);
    const ids = batch.map((r) => encodeURIComponent(String(r.roblox_id))).join(",");
    const res = await fetch(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${ids}&size=420x420&format=Png&isCircular=false`);
    if (!res.ok) { console.error("[avatars] thumbnails", res.status); break; }
    const body = await res.json().catch(() => ({}));
    const urls = new Map<string, string>();
    for (const d of body?.data || []) if (d && d.state === "Completed" && d.imageUrl) urls.set(String(d.targetId), String(d.imageUrl));
    for (const r of batch) {
      const url = urls.get(String(r.roblox_id));
      if (url && url !== r.avatar_url && url.length <= 500 && await save(admin, r, url)) out.roblox++;
    }
  }

  const dc = rows.filter((r) => !rb.includes(r) && (DISCORD_HOST.test(r.avatar_url || "") || (!r.avatar_url && DISCORD_HOST.test(r.meta_avatar || ""))));
  for (const r of dc) {
    const cur = r.avatar_url || "";
    const meta = DISCORD_HOST.test(r.meta_avatar || "") ? String(r.meta_avatar) : "";
    if (meta && meta !== cur && meta.length <= 500 && await loads(meta) === true) {
      if (await save(admin, r, meta)) out.discord++;
      continue;
    }
    if (cur && await loads(cur) === false && await save(admin, r, null)) out.cleared++;
  }
  return out;
}
