// Where Google sign-in should come back to.
// In the website: straight to /auth/callback. Inside the CVN phone app (its browser identifies as "CVNApp"),
// Google must open in the phone's real browser, so it comes back through the app link cvnapp://auth-callback,
// and the app then finishes the sign-in inside itself.
export function oauthRedirect(callbackPathAndQuery) {
  const path = callbackPathAndQuery.startsWith('/') ? callbackPathAndQuery : `/${callbackPathAndQuery}`;
  if (typeof navigator !== 'undefined' && /CVNApp/.test(navigator.userAgent)) {
    return `cvnapp://auth-callback?to=${encodeURIComponent(path)}`;
  }
  return `${window.location.origin}${path}`;
}
