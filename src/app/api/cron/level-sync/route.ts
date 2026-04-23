import { runLevelSyncJob } from "@/lib/run-level-sync";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { NextResponse } from "next/server";

function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;

  const auth = request.headers.get("authorization");
  if (auth === `Bearer ${secret}`) return true;

  const url = new URL(request.url);
  const q = url.searchParams.get("secret");
  return q === secret;
}

/**
 * 定时同步：拉取指标 + 抖音分析 → 写入 Supabase +（默认）本地 JSON。
 * 部署在 Vercel 时由 Cron 调用；本地可带 Authorization: Bearer $CRON_SECRET 手动触发。
 */
export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  if (!createSupabaseServiceRoleClient()) {
    return NextResponse.json(
      {
        error: "未配置 SUPABASE_SERVICE_ROLE_KEY，无法写入数据库。请在环境变量中设置后重试。",
      },
      { status: 503 }
    );
  }

  try {
    const outcome = await runLevelSyncJob();
    if (!outcome.persistedDatabase) {
      return NextResponse.json(
        {
          ok: false,
          error: "数据库写入失败，请检查表是否已创建、RLS 与 SUPABASE_SERVICE_ROLE_KEY。",
          checkedAt: outcome.result.checkedAt,
          persistedLocalFiles: outcome.persistedLocalFiles,
        },
        { status: 500 }
      );
    }
    return NextResponse.json({
      ok: true,
      checkedAt: outcome.result.checkedAt,
      persistedDatabase: outcome.persistedDatabase,
      persistedLocalFiles: outcome.persistedLocalFiles,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "未知错误";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
