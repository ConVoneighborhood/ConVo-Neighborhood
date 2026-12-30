export default function MailTabs({ on, team, market, master }) {
  const tabs = [['inbox', '/mail', 'Mailbox'], market && ['marketing', '/mail/marketing', 'Marketing'], team && ['compliance', '/mail/compliance', 'Daily check'], master && ['settings', '/mail/settings', 'Settings']].filter(Boolean);
  return tabs.length > 1 ? <nav className="tabs" aria-label="Mail">{tabs.map(([k, href, t]) => <a key={k} href={href} className={k === on ? 'on' : ''} aria-current={k === on ? 'page' : undefined}>{t}</a>)}</nav> : null;
}
