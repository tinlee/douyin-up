import { fetchLevelChecksFromDatabase } from "@/lib/level-repository";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { NextResponse } from "next/server";

/** 仅从 Supabase `level_checks` 读取，不读本地 JSON。 */
export async function GET() {
  try {
    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "未配置 Supabase（NEXT_PUBLIC_SUPABASE_URL 与 Publishable/Anon Key），无法从数据库读取。" },
        { status: 503 }
      );
    }

    const history = await fetchLevelChecksFromDatabase();
    return NextResponse.json({
      total: history.length,
      history,
      source: "database",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
