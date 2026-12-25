'use client';
import { useMemo, useState } from 'react';
import { createClient } from '@/lib/supabase/client';

export function ContactedToggle({ id, contacted }) {
  const supabase = useMemo(() => createClient(), []);
  const [on, setOn] = useState(contacted);
  return <input type="checkbox" aria-label="Contacted" checked={on} onChange={async (e) => {
    const v = e.target.checked; setOn(v);
    const { error } = await supabase.from('cvn_waitlist').update({ contacted: v }).eq('id', id);
    if (error) setOn(!v);
  }} />;
}
