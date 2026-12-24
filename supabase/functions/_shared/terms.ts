// The "Last updated" dates of the published legal pages. Bump them whenever
// terms-of-service/ or resell-license/ change, then redeploy get-download-url and the four order
// functions: the version is saved with each order as proof of what the buyer
// agreed to at checkout.
export const TERMS_VERSION = "2026-12-24";
export const RESELL_TERMS_VERSION = "2026-12-25";

// Null when the page did not report a ticked box (an old cached page), so an
// acceptance is never recorded that we were not told about.
export function termsAcceptance(body: { termsAccepted?: unknown; resellTermsAccepted?: unknown } | null | undefined) {
  if (body?.termsAccepted !== true) return null;
  return {
    at: new Date().toISOString(),
    terms: TERMS_VERSION,
    ...(body.resellTermsAccepted === true ? { resell: RESELL_TERMS_VERSION } : {}),
  };
}
