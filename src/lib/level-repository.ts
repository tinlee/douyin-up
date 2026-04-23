import { readLatestLevelFromLocal } from "@/lib/local-storage";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseServiceRoleClient } from "@/lib/supabase/service-role";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { LevelRequirement } from "@/config/level-requirements";
import type { LevelComparisonResult } from "@/types/level";

type LevelRealtimeRow = {
  id: number;
  checked_at: string;
  current_level: number | null;
  next_level: number | null;
  trade_amount: number;
  verify_amount: number;
  avg_video_views: number;
  gap_trade_amount: number | null;
  gap_verify_amount: number | null;
  gap_avg_video_views: number | null;
  gap_need_6000_plus_videos: number | null;
};

function toLevelComparisonResult(row: LevelRealtimeRow): LevelComparisonResult {
  const toLevel = (value: number | null): LevelRequirement["level"] | null => {
    if (value === 4 || value === 5 || value === 6 || value === 7 || value === 8) return value;
    return null;
  };

  return {
    currentLevel: toLevel(row.current_level),
    nextLevel: toLevel(row.next_level),
    currentMetrics: {
      tradeAmount: row.trade_amount,
      verifyAmount: row.verify_amount,
      avgVideoViews: row.avg_video_views,
    },
    nextLevelGap:
      row.gap_trade_amount === null && row.gap_verify_amount === null && row.gap_avg_video_views === null
        ? null
        : {
            tradeAmount: row.gap_trade_amount ?? 0,
            verifyAmount: row.gap_verify_amount ?? 0,
            avgVideoViews: row.gap_avg_video_views ?? 0,
            need6000PlusVideos: row.gap_need_6000_plus_videos ?? undefined,
          },
    checkedAt: row.checked_at,
  };
}

/**
 * 首页/API 用：已配 Supabase 时优先读库；库中尚无行时回退 `data/level-latest.json`。
 * 未配 Supabase 时仅尝试本地文件。
 */
export async function fetchLatestLevelForDisplay(): Promise<LevelComparisonResult | null> {
  if (isSupabaseConfigured()) {
    const fromDb = await fetchLatestLevelFromDatabase();
    if (fromDb) return fromDb;
  }
  return readLatestLevelFromLocal();
}

/** 从数据库读取最新快照（Publishable + RLS 可读） */
export async function fetchLatestLevelFromDatabase(): Promise<LevelComparisonResult | null> {
  if (!isSupabaseConfigured()) return null;

  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("level_realtime")
    .select(
      "id,checked_at,current_level,next_level,trade_amount,verify_amount,avg_video_views,gap_trade_amount,gap_verify_amount,gap_avg_video_views,gap_need_6000_plus_videos"
    )
    .eq("id", 1)
    .maybeSingle();

  if (error || !data) return null;
  return toLevelComparisonResult(data as unknown as LevelRealtimeRow);
}

/** 历史列表（新→旧） */
export async function fetchLevelChecksFromDatabase(limit = 500): Promise<LevelComparisonResult[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = createSupabaseServerClient();
  const { data, error } = await supabase
    .from("level_checks")
    .select("result")
    .order("checked_at", { ascending: false })
    .limit(limit);

  if (error || !data) return [];
  return data.map((row) => row.result as LevelComparisonResult);
}

/**
 * 将一次同步结果写入 Supabase（需 SUPABASE_SERVICE_ROLE_KEY）。
 * @returns 是否已成功写入数据库
 */
export async function persistLevelSnapshotToDatabase(
  result: LevelComparisonResult
): Promise<boolean> {
  const service = createSupabaseServiceRoleClient();
  if (!service) return false;

  const checkedAt = result.checkedAt;
  const { error: upsertErr } = await service.from("level_realtime").upsert(
    {
      id: 1,
      updated_at: checkedAt,
      checked_at: checkedAt,
      current_level: result.currentLevel,
      next_level: result.nextLevel,
      trade_amount: Math.round(result.currentMetrics.tradeAmount),
      verify_amount: Math.round(result.currentMetrics.verifyAmount),
      avg_video_views: Math.round(result.currentMetrics.avgVideoViews),
      gap_trade_amount: result.nextLevelGap ? Math.round(result.nextLevelGap.tradeAmount) : null,
      gap_verify_amount: result.nextLevelGap ? Math.round(result.nextLevelGap.verifyAmount) : null,
      gap_avg_video_views: result.nextLevelGap ? Math.round(result.nextLevelGap.avgVideoViews) : null,
      gap_need_6000_plus_videos: result.nextLevelGap?.need6000PlusVideos ?? null,
    },
    { onConflict: "id" }
  );

  if (upsertErr) {
    console.error("[persistLevelSnapshotToDatabase] level_realtime", upsertErr);
    return false;
  }

  const payload = result as unknown as Record<string, unknown>;
  const { error: insertErr } = await service.from("level_checks").insert({
    checked_at: checkedAt,
    result: payload,
  });

  if (insertErr) {
    console.error("[persistLevelSnapshotToDatabase] level_checks", insertErr);
    return false;
  }

  const day = checkedAt.slice(0, 10);
  if (result.videoAnalysis?.hourlyGrowth?.length) {
    const rows = result.videoAnalysis.hourlyGrowth.map((slot) => ({
      day,
      slot_label: slot.slot,
      growth: Math.round(slot.growth),
      updated_at: checkedAt,
    }));

    const { error: hgErr } = await service.from("hourly_growth_slots").upsert(rows, {
      onConflict: "day,slot_label",
    });

    if (hgErr) {
      console.error("[persistLevelSnapshotToDatabase] hourly_growth_slots", hgErr);
    }
  }

  return true;
}
