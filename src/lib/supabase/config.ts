/**
 * Supabase 连接配置（从环境变量读取，勿在代码里写死密钥）。
 *
 * - NEXT_PUBLIC_SUPABASE_URL：项目 URL
 * - NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY：Publishable key（新版）
 * - 若仍使用 anon key，可设置 NEXT_PUBLIC_SUPABASE_ANON_KEY（二选一）
 */
export function getSupabaseUrl(): string | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return url && url.length > 0 ? url : null;
}

function getSupabasePublishableKey(): string | null {
  const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (publishable) return publishable;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return anon && anon.length > 0 ? anon : null;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey());
}

export function requireSupabaseConfig(): { url: string; key: string } {
  const url = getSupabaseUrl();
  const key = getSupabasePublishableKey();
  if (!url || !key) {
    throw new Error(
      "缺少 Supabase 环境变量：请设置 NEXT_PUBLIC_SUPABASE_URL 与 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY（或 NEXT_PUBLIC_SUPABASE_ANON_KEY）"
    );
  }
  return { url, key };
}
