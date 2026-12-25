import AuthPanel from '@/components/AuthPanel';
import ComingSoon from '@/components/ComingSoon';

// Accounts are being tested with the team. New sign-ups join the waiting list instead.
// (The earlier sign-up form is in git history; bring it back when accounts open to everyone.)
export const metadata = { title: 'Create digital key: coming soon' };
export default function Register() {
  return (
    <AuthPanel lottie="digital-key" title="Create digital key" heading="Accounts are coming soon"
      lede="Your digital key will open your door to the Neighborhood.">
      <ComingSoon source="register" />
      <p className="auth-alt">On the ConVo team? <a href="/login#team">Team sign-in</a></p>
    </AuthPanel>
  );
}
