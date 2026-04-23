import type { LevelComparisonResult, VideoSnapshot, VideoTop20Record } from "@/types/level";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const LATEST_FILE = path.join(DATA_DIR, "level-latest.json");
const HISTORY_FILE = path.join(DATA_DIR, "level-history.json");
const VIDEO_LATEST_FILE = path.join(DATA_DIR, "video-top20-latest.json");
const VIDEO_HISTORY_FILE = path.join(DATA_DIR, "video-top20-history.json");
const HOURLY_GROWTH_FILE = path.join(DATA_DIR, "hourly-growth.json");
const MAX_HISTORY_COUNT = 500;

const ensureDataDir = async () => {
  await mkdir(DATA_DIR, { recursive: true });
};

const safeReadJson = async <T>(filePath: string, fallback: T): Promise<T> => {
  try {
    const raw = await readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
};

/** 读取本地最近一次快照（无文件或格式无效时返回 null） */
export const readLatestLevelFromLocal = async (): Promise<LevelComparisonResult | null> => {
  try {
    const raw = await readFile(LATEST_FILE, "utf-8");
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return null;
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.checkedAt !== "string" || obj.checkedAt.length === 0) return null;
    return parsed as LevelComparisonResult;
  } catch {
    return null;
  }
};

export const saveLevelResultToLocal = async (result: LevelComparisonResult) => {
  await ensureDataDir();
  await writeFile(LATEST_FILE, JSON.stringify(result, null, 2), "utf-8");

  const history = await safeReadJson<LevelComparisonResult[]>(HISTORY_FILE, []);
  const nextHistory = [result, ...history].slice(0, MAX_HISTORY_COUNT);
  await writeFile(HISTORY_FILE, JSON.stringify(nextHistory, null, 2), "utf-8");
};

export const saveLatestVideoTop20ToLocal = async (videos: VideoSnapshot[]) => {
  await ensureDataDir();
  await writeFile(VIDEO_LATEST_FILE, JSON.stringify(videos, null, 2), "utf-8");
};

export const readVideoTop20OneHourAgoFromLocal = async (now: Date) => {
  await ensureDataDir();
  const history = await safeReadJson<VideoTop20Record[]>(VIDEO_HISTORY_FILE, []);
  const targetTs = now.getTime() - 60 * 60 * 1000;

  for (const record of history) {
    const checkedAtTs = new Date(record.checkedAt).getTime();
    if (Number.isFinite(checkedAtTs) && checkedAtTs <= targetTs) {
      return record.videos;
    }
  }

  const oldestRecord = history.at(-1);
  return oldestRecord?.videos ?? [];
};

export const saveVideoTop20HistoryToLocal = async (checkedAt: string, videos: VideoSnapshot[]) => {
  await ensureDataDir();
  const history = await safeReadJson<VideoTop20Record[]>(VIDEO_HISTORY_FILE, []);
  const nextHistory = [{ checkedAt, videos }, ...history].slice(0, MAX_HISTORY_COUNT);
  await writeFile(VIDEO_HISTORY_FILE, JSON.stringify(nextHistory, null, 2), "utf-8");
};

export const readVideoTop20HistoryFromLocal = async () => {
  await ensureDataDir();
  return safeReadJson<VideoTop20Record[]>(VIDEO_HISTORY_FILE, []);
};

type HourlyGrowthMap = Record<string, number>;

const toHourKey = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hour = String(date.getHours()).padStart(2, "0");
  return `${year}-${month}-${day}-${hour}`;
};

export const saveCurrentHourGrowthToLocal = async (now: Date, growth: number) => {
  await ensureDataDir();
  const map = await safeReadJson<HourlyGrowthMap>(HOURLY_GROWTH_FILE, {});
  const hourKey = toHourKey(now);
  const prev = map[hourKey] ?? 0;

  // 同一整点小时只增不减，避免接口波动导致刷新后回退/清空
  map[hourKey] = Math.max(prev, growth);
  await writeFile(HOURLY_GROWTH_FILE, JSON.stringify(map, null, 2), "utf-8");
};

export const readHourlyGrowthForDayFromLocal = async (now: Date) => {
  await ensureDataDir();
  const map = await safeReadJson<HourlyGrowthMap>(HOURLY_GROWTH_FILE, {});
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const prefix = `${year}-${month}-${day}-`;

  const slots: { slot: string; growth: number }[] = [];
  for (let hour = 0; hour < 24; hour += 1) {
    const hourStr = String(hour).padStart(2, "0");
    const key = `${prefix}${hourStr}`;
    slots.push({
      slot: `${hour}-${hour + 1}`,
      growth: map[key] ?? 0,
    });
  }
  return slots;
};
