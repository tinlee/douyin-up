import type { LevelRequirement } from "@/config/level-requirements";

export type Metrics = {
  tradeAmount: number;
  verifyAmount: number;
  avgVideoViews: number;
};

export type VideoSnapshot = {
  itemId: string;
  title: string;
  publishDate?: string;
  playCount: number;
  isNew: boolean;
};

export type VideoTop20Record = {
  checkedAt: string;
  videos: VideoSnapshot[];
};

export type VideoGrowthItem = {
  itemId: string;
  title: string;
  previousPlayCount: number;
  currentPlayCount: number;
  /** 相对当前整点时段内首次快照的增长 */
  growth: number;
  /** 相对约「当前时间 - 60 分钟」快照的增长（滚动自然一小时） */
  naturalGrowth: number;
  isNew: boolean;
};

export type VideoAnalysis = {
  top20: VideoSnapshot[];
  newTop10: VideoSnapshot[];
  growthTop: VideoGrowthItem[];
  hourlyGrowth: {
    slot: string;
    growth: number;
  }[];
};

export type LevelGap = {
  tradeAmount: number;
  verifyAmount: number;
  avgVideoViews: number;
  need6000PlusVideos?: number;
};

export type LevelComparisonResult = {
  currentLevel: LevelRequirement["level"] | null;
  nextLevel: LevelRequirement["level"] | null;
  currentMetrics: Metrics;
  nextLevelGap: LevelGap | null;
  checkedAt: string;
  videoAnalysis?: VideoAnalysis;
};
