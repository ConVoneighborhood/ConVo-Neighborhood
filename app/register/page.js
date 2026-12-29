import AuthPanel from '@/components/AuthPanel';
import ComingSoon from '@/components/ComingSoon';

// Accounts are being tested with the team. New sign-ups join the waiting list instead.
// (The earlier sign-up form is in git history; bring it back when accounts open to everyone.)
export const metadata = { title: 'Join the Neighborhood: coming soon' };
export default function Register() {
  return (
    <AuthPanel lottie="digital-key" title="Anyone can join the Neighborhood" heading="Join the waiting list"
      lede="A job with us, a job somewhere else, help with your business, or a partnership: every level of life is welcome.">
      <ComingSoon source="register" />
      <p className="auth-alt">On the ConVo team? <a href="/login#team">Team sign-in</a></p>
    </AuthPanel>
  );
}
