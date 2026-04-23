export type LevelRequirement = {
  level: 4 | 5 | 6 | 7 | 8;
  tradeAmount: number;
  verifyAmount: number;
  avgVideoViews: number;
};

export const LEVEL_REQUIREMENTS: LevelRequirement[] = [
  { level: 4, tradeAmount: 20000, verifyAmount: 15000, avgVideoViews: 6000 },
  { level: 5, tradeAmount: 50000, verifyAmount: 40000, avgVideoViews: 10000 },
  { level: 6, tradeAmount: 100000, verifyAmount: 80000, avgVideoViews: 20000 },
  { level: 7, tradeAmount: 200000, verifyAmount: 150000, avgVideoViews: 35000 },
  { level: 8, tradeAmount: 350000, verifyAmount: 280000, avgVideoViews: 50000 },
];
