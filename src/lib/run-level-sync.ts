import { calcNeed6000PlusVideos, compareLevel } from "@/lib/level-checker";
import { saveLevelResultToLocal } from "@/lib/local-storage";
import { persistLevelSnapshotToDatabase } from "@/lib/level-repository";
import { getMetricsFromRemote } from "@/lib/metrics-source";
import type { LevelComparisonResult } from "@/types/level";

/** 拉取远端 + 抖音并组装与线上一致的检查结果（不写库） */
async function buildLevelComparisonResult(): Promise<LevelComparisonResult> {
  const { metrics, videoAnalysis } = await getMetricsFromRemote();
  const result = compareLevel(metrics);

  if (videoAnalysis) {
    result.videoAnalysis = videoAnalysis;
    if (result.nextLevelGap) {
      const top10 = videoAnalysis.top20.slice(0, 10).map((item) => item.playCount);
      const need6000 = calcNeed6000PlusVideos(top10);
      if (need6000 !== null) {
        result.nextLevelGap.need6000PlusVideos = need6000;
      }
    }
  }

  return result;
}

export type LevelSyncJobOutcome = {
  result: LevelComparisonResult;
  persistedDatabase: boolean;
  persistedLocalFiles: boolean;
};

/**
 * 定时任务入口：抓取 → 写 Supabase（需 service_role）→ 可选写本地 JSON。
 */
export async function runLevelSyncJob(): Promise<LevelSyncJobOutcome> {
  const result = await buildLevelComparisonResult();

  const persistedDatabase = await persistLevelSnapshotToDatabase(result);

  const persistLocal = process.env.LEVEL_PERSIST_LOCAL !== "false";
  if (persistLocal) {
    await saveLevelResultToLocal(result);
  }

  return {
    result,
    persistedDatabase,
    persistedLocalFiles: persistLocal,
  };
}
