import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseConfig } from "@/lib/supabase/config";

/**
 * 服务端（Route Handler、Server Action、Server Component 等）使用的 Supabase 客户端。
 * 使用 Publishable / anon key，受 RLS 约束；后台特权请用 service_role（勿用 NEXT_PUBLIC）。
 */
export function createSupabaseServerClient(): SupabaseClient {
  const { url, key } = requireSupabaseConfig();
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
