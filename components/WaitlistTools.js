'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function ContactedToggle({ id, contacted, table = 'cvn_waitlist', field = 'contacted' }) {
  const supabase = useMemo(() => createClient(), []);
  const [on, setOn] = useState(contacted);
  return <input type="checkbox" aria-label={field === 'handled' ? 'Handled' : 'Contacted'} checked={on} onChange={async (e) => {
    const v = e.target.checked; setOn(v);
    const { error } = await supabase.from(table).update({ [field]: v }).eq('id', id);
    if (error) setOn(!v);
  }} />;
}
