// Works with either name: the Supabase integration sets NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
// older setups use NEXT_PUBLIC_SUPABASE_ANON_KEY.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
