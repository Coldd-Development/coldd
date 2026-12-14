// Who really sent an email. The receiving server (Migadu, "mxNN.migadu.com")
// puts its own Authentication-Results header on top of every email it accepts
// from outside; only that topmost header counts, because a sender can add
// look-alike headers further down. Mail sent from one of our own coldd.dev
// mailboxes is never checked by the receiving server and has no such header.

type Header = { key?: string; value?: string };
type MailLike = { headers?: Header[] };

export function receivingServerAuth(mail: MailLike): string | null {
  const top = (mail.headers || []).find((h) => String(h.key || "").toLowerCase() === "authentication-results");
  return top ? String(top.value || "").toLowerCase() : null;
}

// True when the receiving server saw a DMARC pass for exactly this From domain.
export function dmarcAligned(mail: MailLike, fromDomain: string): boolean {
  const ar = receivingServerAuth(mail);
  if (!ar || !/^\s*mx\d*\.migadu\.com\s*;/.test(ar)) return false;
  const m = /\bdmarc=pass\b[^;]*?header\.from=([a-z0-9.-]+)/.exec(ar);
  return !!m && m[1] === fromDomain.toLowerCase();
}

// The domain itself or one of its subdomains (dots compared literally).
export function domainIn(domain: string, list: string[]): boolean {
  const d = domain.toLowerCase();
  return list.some((x) => d === x || d.endsWith("." + x));
}
