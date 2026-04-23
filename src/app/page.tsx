import { LevelDashboard } from "@/components/level-dashboard";
import { fetchLatestLevelForDisplay } from "@/lib/level-repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { LevelComparisonResult } from "@/types/level";

export default async function Home() {
  let initialData: LevelComparisonResult | null = null;
  let initialError = "";

  try {
    initialData = await fetchLatestLevelForDisplay();
    if (!initialData) {
      initialError = isSupabaseConfigured()
        ? "数据库暂无快照，且本地无 data/level-latest.json。请配置 SUPABASE_SERVICE_ROLE_KEY 与 CRON_SECRET 后调用 GET /api/cron/level-sync（Authorization: Bearer <CRON_SECRET>）完成首次同步。"
        : "未配置 Supabase（NEXT_PUBLIC_SUPABASE_URL 与 Publishable/Anon Key），且本地无 data/level-latest.json。";
    }
  } catch (error) {
    initialError = error instanceof Error ? error.message : "未知错误";
  }

  return <LevelDashboard initialData={initialData} initialError={initialError} />;
}
