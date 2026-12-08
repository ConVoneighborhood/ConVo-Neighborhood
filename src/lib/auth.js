// Hand-off from the website to the Neighborhood Portal app (site.portalUrl), which runs the real accounts:
// Supabase email/password and Google sign-in. The portal checks the chosen "I am a…" against the account
// type on file and turns away anyone who picks the wrong one.

/** Website account-type values use dashes; the portal's use underscores (job-seeker → job_seeker). */
export const portalType = (value) => value.replace(/-/g, '_');

/** Portal URL for signing in (page 'login') or creating an account (page 'register'). */
export function portalLink(portalUrl, page, type, google = false) {
  const q = new URLSearchParams({ type: portalType(type) });
  if (google) q.set('provider', 'google');
  return `${portalUrl}/${page}?${q}`;
}
