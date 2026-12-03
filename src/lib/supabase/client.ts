import { createClient, SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  process.env.SUPABASE_URL ||
  "https://vkfghrromjhemjmreuwr.supabase.co";

const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_Q6GgCbF0JxKLRox-uN7t-g__d20BZRg";

let browserClient: SupabaseClient | null = null;
let adminClient: SupabaseClient | null = null;

/**
 * Public / Browser Supabase Client (uses publishable key & respects RLS)
 */
export function getSupabaseClient(): SupabaseClient {
  if (!browserClient) {
    browserClient = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }
  return browserClient;
}

/**
 * Server-side Admin Supabase Client (uses server-only SUPABASE_SECRET_KEY to bypass RLS for webhooks, CMI callbacks, and Hostaway sync)
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") {
    return getSupabaseClient();
  }
  if (!adminClient) {
    const secretKey = process.env.SUPABASE_SECRET_KEY || supabasePublishableKey;
    adminClient = createClient(supabaseUrl, secretKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return adminClient;
}
