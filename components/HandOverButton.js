'use client';
// The Handover button in the header, on every page. It is always ready: each handover leads to the next one. On a project, book or business page it brings that work along.
import { usePathname } from 'next/navigation';
export const handLink = (path) => {
  const m = (path || '').match(/^\/(projects|books|business)\/([0-9a-f-]{36})$/);
  return `/handover/new${m ? `?${{ projects: 'project', books: 'book', business: 'business' }[m[1]]}=${m[2]}` : ''}`;
};
export default function HandOverButton() {
  const path = usePathname();
  return <a className="hand-btn" href={handLink(path)}>Handover</a>;
}
