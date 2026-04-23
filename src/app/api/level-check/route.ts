import { fetchLatestLevelForDisplay } from "@/lib/level-repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { NextResponse } from "next/server";

const NO_SNAPSHOT_MSG =
  "暂无快照：数据库 level_realtime 为空且本地无 data/level-latest.json。请完成一次 /api/cron/level-sync 或准备本地 JSON。";

/** 优先 Supabase `level_realtime`，否则回退本地 JSON；不触发抖音/远端实时拉取。 */
export async function GET() {
  try {
    const payload = await fetchLatestLevelForDisplay();
    if (!payload) {
      return NextResponse.json(
        {
          error: isSupabaseConfigured()
            ? NO_SNAPSHOT_MSG
            : "未配置 Supabase，且本地无 data/level-latest.json。",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
