import { LEVEL_REQUIREMENTS } from "@/config/level-requirements";
import type { LevelRequirement } from "@/config/level-requirements";
import type { LevelComparisonResult, Metrics } from "@/types/level";

const getNextLevel = (
  level: LevelRequirement["level"] | null
): LevelRequirement["level"] | null => {
  if (level === null) {
    return 4;
  }

  return level >= 8 ? null : ((level + 1) as LevelRequirement["level"]);
};

export const compareLevel = (metrics: Metrics): LevelComparisonResult => {
  let currentLevel: LevelRequirement["level"] | null = null;

  for (const requirement of LEVEL_REQUIREMENTS) {
    const isMatched =
      metrics.tradeAmount >= requirement.tradeAmount &&
      metrics.verifyAmount >= requirement.verifyAmount &&
      metrics.avgVideoViews >= requirement.avgVideoViews;

    if (isMatched) {
      currentLevel = requirement.level;
      continue;
    }

    break;
  }

  const nextLevel = getNextLevel(currentLevel);
  const nextRequirement = LEVEL_REQUIREMENTS.find((item) => item.level === nextLevel);

  const nextLevelGap = nextRequirement
    ? {
        tradeAmount: Math.max(nextRequirement.tradeAmount - metrics.tradeAmount, 0),
        verifyAmount: Math.max(nextRequirement.verifyAmount - metrics.verifyAmount, 0),
        avgVideoViews: Math.max(nextRequirement.avgVideoViews - metrics.avgVideoViews, 0),
      }
    : null;

  return {
    currentLevel,
    nextLevel,
    currentMetrics: metrics,
    nextLevelGap,
    checkedAt: new Date().toISOString(),
  };
};

export const calcNeed6000PlusVideos = (top10PlayCounts: number[]): number | null => {
  if (top10PlayCounts.length === 0) {
    return null;
  }

  const targetAvg = 6000;
  const values = [...top10PlayCounts];
  const n = values.length;

  const avg = values.reduce((acc, curr) => acc + curr, 0) / n;
  if (avg >= targetAvg) {
    return 0;
  }

  // 前10按展示顺序，最后几个是“尾部”视频，按你的规则从尾部开始替换为6000
  for (let k = 1; k <= n; k += 1) {
    const replaced = values.map((value, index) => (index >= n - k ? Math.max(value, 6000) : value));
    const replacedAvg = replaced.reduce((acc, curr) => acc + curr, 0) / n;
    if (replacedAvg >= targetAvg) {
      return k;
    }
  }

  return n;
};
