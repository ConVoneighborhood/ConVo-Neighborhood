'use client';
// The signed-in menu. On a computer it is always open; on a phone it folds behind one Menu button so it never covers the page.
import { useState } from 'react';
export default function PortalMenu({ alerts = 0, children }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="menu-btn" aria-expanded={open} aria-controls="portal-nav" onClick={() => setOpen(!open)}>{open ? '✕ Close' : '☰ Menu'}{!open && alerts > 0 && <span className="badge" aria-label={`${alerts} new`}>{alerts}</span>}</button>
      <nav id="portal-nav" className={`topnav portal-nav${open ? ' open' : ''}`} aria-label="Portal" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>{children}</nav>
    </>
  );
}
