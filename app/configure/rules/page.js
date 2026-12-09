import { masterSession, CfgHero } from '@/lib/configureServer';
import { SettingsForm, ApplyOnboardingRules } from '@/components/ConfigureTools';

export const dynamic = 'force-dynamic';
const FIELDS = [
  ['SE Training Hub (weekly check-ins)', [
    { key: 'min_weekly_coursework_hours', label: 'Minimum weekly coursework hours', type: 'number', help: 'Below this, the SE is told to boost coursework' },
    { key: 'min_coursework_share', label: 'Minimum coursework share', type: 'number', suffix: '%', help: 'Coursework hours divided by all logged hours' },
    { key: 'missed_deadlines_mentor', label: 'Missed deadlines before the supervisor steps in', type: 'number' },
    { key: 'off_track_weeks_upline', label: 'Off-track weeks before the upline is alerted', type: 'number' },
    { key: 'training_months', label: 'Training phase length', type: 'number', suffix: 'months', help: 'Sets “training ends” for new Residents' },
  ]],
  ['Contractor onboarding', [
    { key: 'pass_mark', label: 'Pass mark', type: 'number', suffix: '%' },
    { key: 'retake_wait_hours', label: 'Wait before a retake', type: 'number', suffix: 'hours' },
    { key: 'attempts_before_mentor', label: 'Attempts before a supervisor meeting is required', type: 'number' },
  ]],
  ['Kinfolk rapport', [{ key: 'touchpoint_days', label: 'Days between rapport touchpoints', type: 'number', help: 'Logging a meeting sets the partner’s next touchpoint' }]],
];

export default async function Rules() {
  const { supabase } = await masterSession('/configure/rules');
  const { data } = await supabase.from('cvn_settings').select('value').eq('key', 'rules').maybeSingle();
  return (
    <>
      <CfgHero title="📏 Rules & thresholds" sub="The firm’s operating rules from System Setup → Command Center. SE rules apply to the next check-in. Onboarding rules apply when you press “Apply”." />
      <div className="card"><SettingsForm settingKey="rules" value={data?.value} fields={FIELDS} after={<ApplyOnboardingRules />} /></div>
    </>
  );
}
