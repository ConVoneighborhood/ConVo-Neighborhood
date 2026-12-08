// Virtual Workstation: the dual-screen desk every contractor, Owner and C-Suite member gets. Same look for all.
import { isStaff, isDesk } from '@/lib/roles';

// Who gets a virtual workstation: approved Residents (contractors) and everyone on the firm team or in leadership.
export const hasWorkstation = (p) => !!p && p.status === 'approved' && (p.account_type === 'resident' || isStaff(p) || isDesk(p));

// Back-office platforms, from OCD → "Back Office Portal" (links checked Dec 2026; the OCD's Facebook link pointed to Teams and is corrected here).
// embed: whether the platform lets other sites show it inside a window. Most big platforms block this
// (their servers refuse to load inside another site), so those open as a launch card with "Open beside".
export const PLATFORMS = [
  { key: 'suitedash', name: 'SuiteDash', url: 'https://app.suitedash.com/', icon: '🧩', color: '#2f6fd1', embed: false },
  { key: 'teams', name: 'Microsoft Teams', url: 'https://teams.live.com/v2/', icon: '👥', color: '#5b5fc7', embed: false },
  { key: 'liveplan', name: 'LivePlan', url: 'https://app.liveplan.com/login', icon: '📈', color: '#2a9d8f', embed: false },
  { key: 'facebook', name: 'Facebook', url: 'https://www.facebook.com/', icon: '📘', color: '#1877f2', embed: false },
  { key: 'amazon', name: 'Amazon', url: 'https://www.amazon.com/', icon: '📦', color: '#ff9900', embed: false },
  { key: 'adobe', name: 'Adobe', url: 'https://account.adobe.com/', icon: '🎨', color: '#e1251b', embed: false },
  { key: 'calendly', name: 'Calendly', url: 'https://calendly.com/app/scheduling/meeting_types/user/me', icon: '📅', color: '#006bff', embed: false },
  { key: 'instagram', name: 'Instagram', url: 'https://www.instagram.com/accounts/login/', icon: '📸', color: '#d62976', embed: false },
  { key: 'x', name: 'X (Twitter)', url: 'https://x.com/i/flow/login', icon: '✖️', color: '#14171a', embed: false },
  { key: 'coursera', name: 'Coursera', url: 'https://www.coursera.org/', icon: '🎓', color: '#0056d2', embed: false },
  { key: 'hostinger', name: 'Hostinger', url: 'https://hpanel.hostinger.com/', icon: '🌐', color: '#673de6', embed: false },
  { key: 'canva', name: 'Canva', url: 'https://www.canva.com/', icon: '🖌️', color: '#00c4cc', embed: false },
  { key: 'gcloud', name: 'Google Cloud Console', url: 'https://console.cloud.google.com/home/dashboard?project=convo-neighborhood-portal', icon: '☁️', color: '#4285f4', embed: false },
  { key: 'industries', name: 'Global Master List of Industries', url: 'https://docs.google.com/document/d/11EFFxUDTfjPDnNsDUfAxUR2zzm11nLDVDZC_t67MxKg/preview', icon: '📄', color: '#a87508', embed: true },
];

// Portal pages that open inside a window (same site, so they always embed). Shown by what the person can open.
export const PORTAL_APPS = [
  { key: 'p-messages', name: 'Messages', url: '/messages', icon: '💬', color: '#2f6fd1' },
  { key: 'p-projects', name: 'Projects', url: '/projects', icon: '🗂️', color: '#e8701a', staff: true },
  { key: 'p-hq', name: 'Hero HQ', url: '/hq', icon: '🦸', color: '#2f6fd1', resident: true },
  { key: 'p-onboarding', name: 'Onboarding', url: '/onboarding', icon: '🧭', color: '#3f8f4a' },
  { key: 'p-business', name: 'Business Packaging', url: '/business', icon: '🏪', color: '#a87508' },
  { key: 'p-books', name: 'Books', url: '/books', icon: '📚', color: '#b5461a', staff: true },
  { key: 'p-career', name: 'Job Seekers', url: '/career/pipeline', icon: '🚀', color: '#3aa0d8', staff: true },
  { key: 'p-roster', name: 'SE Roster', url: '/hq/roster', icon: '🧑‍💻', color: '#24345c', staff: true },
  { key: 'p-meetings', name: 'Meetings', url: '/meetings', icon: '🎥', color: '#7a4fc2' },
  { key: 'p-admin', name: 'Command Deck', url: '/admin', icon: '🛰️', color: '#b3261e', desk: true },
  { key: 'p-configure', name: 'Configure', url: '/configure', icon: '⚙️', color: '#b3261e', master: true },
];

// Built-in tools (rendered by the workstation itself, not an iframe).
export const TOOLS = [
  { key: 't-checklist', name: 'Owner Master Checklist', icon: '✅', color: '#ec6d36', master: true },
  { key: 't-checklist-guide', name: 'Checklist Guide', icon: '📘', color: '#715540', master: true },
  { key: 't-board', name: 'Idea Board', icon: '🧠', color: '#3f8f4a' },
  { key: 't-notes', name: 'Sticky Notes', icon: '🗒️', color: '#e9b949' },
];

export const WALLPAPERS = {
  groove: { name: 'Groove gold', css: 'repeating-linear-gradient(115deg, #f6d58a 0 34px, #ec6d36 34px 68px, #b5461a 68px 102px, #e9b949 102px 136px)' },
  sunset: { name: 'Sunset orange', css: 'linear-gradient(160deg, #ec6d36 0%, #ed7e39 45%, #e9b949 100%)' },
  espresso: { name: 'Espresso night', css: 'radial-gradient(circle at 20% 15%, #715540 0, #2f2219 60%)' },
  paper: { name: 'Cream paper', css: 'linear-gradient(180deg, #fff4ec, #fbe3cf)' },
  neighborhood: { name: 'The Neighborhood', css: "linear-gradient(rgba(47,34,25,.25), rgba(47,34,25,.25)), url('/images/neighborhood-still.webp') center / cover" },
};

export const DEFAULT_LAYOUT = (master) => ({
  mode: 'dual',
  split: 50,
  wallpapers: ['groove', 'espresso'],
  windows: master
    ? [
        { id: 'w1', app: 't-checklist', screen: 0, x: 3, y: 4, w: 94, h: 90, z: 2 },
        { id: 'w2', app: 'p-messages', screen: 1, x: 3, y: 4, w: 58, h: 90, z: 1 },
        { id: 'w3', app: 'suitedash', screen: 1, x: 52, y: 8, w: 45, h: 84, z: 3 },
      ]
    : [
        { id: 'w1', app: 'p-messages', screen: 0, x: 3, y: 4, w: 94, h: 90, z: 1 },
        { id: 'w2', app: 't-board', screen: 1, x: 3, y: 4, w: 94, h: 90, z: 2 },
      ],
  custom: [],
  notes: '',
  board: { cards: [] },
});
