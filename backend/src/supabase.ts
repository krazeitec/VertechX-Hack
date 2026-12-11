import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const rawUrl = process.env.SUPABASE_URL?.trim() || '';
const url = rawUrl.replace(/\/rest\/v1\/?$/, '');
const anonKey = process.env.SUPABASE_ANON_KEY?.trim() || '';
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || '';

export const hasSupabaseAuth = Boolean(url && anonKey && serviceKey);

export const supabaseAuth: SupabaseClient | null = hasSupabaseAuth
    ? createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

export const supabaseAdmin: SupabaseClient | null = hasSupabaseAuth
    ? createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
    : null;

export function toAuthEmail(usernameOrEmail: string): string {
    const clean = usernameOrEmail.trim().toLowerCase();
    return clean.includes('@') ? clean : `${clean}@zeroleak.local`;
}
