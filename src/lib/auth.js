// Sign-in rules for the Neighborhood Portal.
//
// Accounts are not connected yet. When the login system (for example Supabase Auth with Google)
// is set up, `signIn` and `signInWithGoogle` call it, then `checkRole` runs before anyone gets in:
// a person can only enter through the account type they registered with.

export const AUTH_CONNECTED = false;

/** True when the account type the person picked matches the one on their account. */
export function roleMatches(accountRole, chosenRole) {
  return Boolean(accountRole) && accountRole === chosenRole;
}

/**
 * Blocks sign-in under the wrong "I am a…". Returns null when the roles match, or the message to show.
 * The message never reveals which type the account really is.
 */
export function checkRole(accountRole, chosenRole, chosenLabel) {
  if (roleMatches(accountRole, chosenRole)) return null;
  return `This account isn’t registered as a ${chosenLabel}. Choose the account type you signed up with and try again.`;
}

export const notConnectedMessage =
  'Portal sign-in opens soon. If you already requested a digital key, we will email you when your portal is ready.';

export const googleNotConnectedMessage =
  'Google sign-in turns on when portal accounts open. Until then, request your digital key and we will email you.';
