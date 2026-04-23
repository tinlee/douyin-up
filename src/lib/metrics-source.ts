import {
  readHourlyGrowthForDayFromLocal,
  readVideoTop20HistoryFromLocal,
  readVideoTop20OneHourAgoFromLocal,
  saveCurrentHourGrowthToLocal,
  saveLatestVideoTop20ToLocal,
  saveVideoTop20HistoryToLocal,
} from "@/lib/local-storage";
import type { Metrics, VideoAnalysis, VideoGrowthItem, VideoSnapshot } from "@/types/level";

type AnyRecord = Record<string, unknown>;

const toNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  return null;
};

const pickFieldNumber = (obj: AnyRecord, keys: string[]): number | null => {
  for (const key of keys) {
    if (key in obj) {
      const value = toNumber(obj[key]);
      if (value !== null) {
        return value;
      }
    }
  }

  return null;
};

const extractVideoList = (payload: unknown): AnyRecord[] => {
  if (!payload || typeof payload !== "object") {
    return [];
  }

  const root = payload as AnyRecord;
  const candidates = [
    root.item_list,
    root.items,
    root.list,
    (root.data as AnyRecord | undefined)?.item_list,
    (root.data as AnyRecord | undefined)?.items,
    (root.data as AnyRecord | undefined)?.list,
  ];

  for (const item of candidates) {
    if (Array.isArray(item)) {
      return item.filter((entry): entry is AnyRecord => !!entry && typeof entry === "object");
    }
  }

  return [];
};

const withCount = (rawUrl: string, count: number): string => {
  const url = new URL(rawUrl);
  url.searchParams.set("count", String(count));
  return url.toString();
};

const getVideoTitle = (video: AnyRecord): string => {
  const titleKeys = ["title", "desc", "description"];
  for (const key of titleKeys) {
    const value = video[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "未命名视频";
};

const getVideoId = (video: AnyRecord): string | null => {
  const idKeys = ["item_id", "aweme_id", "id"];
  for (const key of idKeys) {
    const value = video[key];
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
  }
  return null;
};

const formatPublishDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getVideoPublishDate = (video: AnyRecord): string | undefined => {
  const raw = toNumber(video.create_time);

  if (raw === null) return undefined;

  // 抖音常见是秒级时间戳，也兼容毫秒级。
  const tsMs = raw > 1e12 ? raw : raw * 1000;
  const date = new Date(tsMs);
  if (!Number.isFinite(date.getTime())) return undefined;
  return formatPublishDate(date);
};

const toSnapshots = (videos: AnyRecord[], isNew: boolean): VideoSnapshot[] => {
  const viewKeys = ["play_count", "play_cnt", "aweme_play_cnt", "vv", "view_count"];
  const snapshots: VideoSnapshot[] = [];

  for (const video of videos) {
    const id = getVideoId(video);
    if (!id) {
      continue;
    }

    const fromMetrics =
      video.metrics && typeof video.metrics === "object"
        ? pickFieldNumber(video.metrics as AnyRecord, viewKeys)
        : null;
    const fromRoot = pickFieldNumber(video, viewKeys);
    const playCount = fromMetrics ?? fromRoot;

    if (playCount === null) {
      continue;
    }

    snapshots.push({
      itemId: id,
      title: getVideoTitle(video),
      publishDate: getVideoPublishDate(video),
      playCount,
      isNew,
    });
  }

  return snapshots;
};

const calcAvgTop10 = (snapshots: VideoSnapshot[]): number => {
  const top10 = snapshots.slice(0, 10);
  if (top10.length === 0) {
    return 0;
  }

  const sum = top10.reduce((acc, item) => acc + item.playCount, 0);
  return Math.round(sum / top10.length);
};

const getGrowthTop = (
  slotBaseline: VideoSnapshot[],
  naturalBaseline: VideoSnapshot[],
  current: VideoSnapshot[]
): VideoGrowthItem[] => {
  const slotMap = new Map(slotBaseline.map((item) => [item.itemId, item.playCount]));
  const naturalMap = new Map(naturalBaseline.map((item) => [item.itemId, item.playCount]));
  const growthList = current.map((item) => {
    const previousPlayCount = slotMap.get(item.itemId) ?? item.playCount;
    const naturalPrev = naturalMap.get(item.itemId) ?? item.playCount;
    return {
      itemId: item.itemId,
      title: item.title,
      previousPlayCount,
      currentPlayCount: item.playCount,
      growth: item.playCount - previousPlayCount,
      naturalGrowth: item.playCount - naturalPrev,
      isNew: item.isNew,
    };
  });

  return growthList.sort((a, b) => b.growth - a.growth);
};

const buildPlayCountMap = (videos: VideoSnapshot[]) =>
  new Map(videos.map((item) => [item.itemId, item.playCount]));

const calcTotalGrowth = (fromVideos: VideoSnapshot[], toVideos: VideoSnapshot[]) => {
  const fromMap = buildPlayCountMap(fromVideos);
  return toVideos.reduce((sum, item) => sum + (item.playCount - (fromMap.get(item.itemId) ?? item.playCount)), 0);
};

const getHourStart = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), 0, 0, 0);

const getCurrentHourBaseline = (
  history: { checkedAt: string; videos: VideoSnapshot[] }[],
  now: Date
) => {
  const hourStart = getHourStart(now).getTime();
  const hourEnd = hourStart + 60 * 60 * 1000;
  const records = history
    .map((record) => ({ ...record, ts: new Date(record.checkedAt).getTime() }))
    .filter((record) => Number.isFinite(record.ts) && record.ts >= hourStart && record.ts < hourEnd)
    .sort((a, b) => a.ts - b.ts);

  if (records.length > 0) {
    return records[0].videos;
  }

  // 当前小时暂无记录时，使用最近一次快照兜底，避免使用最老数据导致异常跳变
  const latest = history[0];
  return latest?.videos ?? [];
};

const mergeSnapshots = (primary: VideoSnapshot[], latest: VideoSnapshot[]) => {
  const merged = new Map<string, VideoSnapshot>();

  for (const item of [...primary, ...latest]) {
    const existed = merged.get(item.itemId);
    if (!existed) {
      merged.set(item.itemId, item);
      continue;
    }

    merged.set(item.itemId, {
      itemId: item.itemId,
      title: item.title || existed.title,
      publishDate: item.publishDate || existed.publishDate,
      playCount: Math.max(item.playCount, existed.playCount),
      isNew: item.isNew || existed.isNew,
    });
  }

  return Array.from(merged.values());
};

const buildDouyinHeaders = (cookie: string) => ({
  accept: "application/json, text/plain, */*",
  "cache-control": "no-cache",
  pragma: "no-cache",
  referer: process.env.DOUYIN_REFERER ?? "https://creator.douyin.com/creator-micro/data-center/content",
  "user-agent":
    process.env.DOUYIN_USER_AGENT ??
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36",
  cookie,
  ...(process.env.DOUYIN_X_SECSDK_CSRF_TOKEN
    ? { "x-secsdk-csrf-token": process.env.DOUYIN_X_SECSDK_CSRF_TOKEN }
    : {}),
});

const fetchDouyinSnapshots = async (
  rawUrl: string,
  cookie: string,
  count: number,
  isNew: boolean
) => {
  const resp = await fetch(withCount(rawUrl, count), {
    method: "GET",
    headers: buildDouyinHeaders(cookie),
    cache: "no-store",
  });

  if (!resp.ok) {
    if (resp.status === 401 || resp.status === 403) {
      throw new Error("抖音接口鉴权失败，请更新Cookie后重试");
    }
    throw new Error(`抖音视频列表接口失败: ${resp.status}，请检查Cookie是否过期`);
  }

  const payload = (await resp.json()) as unknown;
  const videos = extractVideoList(payload);
  return toSnapshots(videos, isNew).slice(0, count);
};

type DouyinAnalysisResult = {
  analysis: VideoAnalysis;
  avgTop10Views: number;
};

const getVideoAnalysisFromDouyin = async (): Promise<DouyinAnalysisResult | null> => {
  const douyinUrl = process.env.DOUYIN_ITEM_LIST_URL;
  const douyinLatest10Url = process.env.DOUYIN_LATEST10_URL;
  const cookie = process.env.DOUYIN_COOKIE;

  if ((!douyinUrl && !douyinLatest10Url) || !cookie) {
    return null;
  }

  const mainTop20 = douyinUrl ? await fetchDouyinSnapshots(douyinUrl, cookie, 20, false) : [];
  const latestTop10 = douyinLatest10Url
    ? await fetchDouyinSnapshots(douyinLatest10Url, cookie, 10, true)
    : [];

  const monitored = mergeSnapshots(mainTop20, latestTop10);
  if (monitored.length === 0) {
    throw new Error("抖音接口返回中未找到播放量字段");
  }

  const now = new Date();
  const history = await readVideoTop20HistoryFromLocal();
  const currentHourBaseline = getCurrentHourBaseline(history, now);
  const naturalHourBaseline = await readVideoTop20OneHourAgoFromLocal(now);
  const growthTop = getGrowthTop(currentHourBaseline, naturalHourBaseline, monitored);
  const currentHourGrowth = Math.max(calcTotalGrowth(currentHourBaseline, monitored), 0);
  await saveCurrentHourGrowthToLocal(now, currentHourGrowth);
  const hourlyGrowth = await readHourlyGrowthForDayFromLocal(now);

  await saveLatestVideoTop20ToLocal(monitored);
  await saveVideoTop20HistoryToLocal(now.toISOString(), monitored);

  return {
    analysis: {
      top20: mainTop20,
      newTop10: latestTop10,
      growthTop,
      hourlyGrowth,
    },
    avgTop10Views: calcAvgTop10(mainTop20.length > 0 ? mainTop20 : monitored),
  };
};

export type RemoteMetricsResult = {
  metrics: Metrics;
  videoAnalysis: VideoAnalysis | null;
};

export const getMetricsFromRemote = async (): Promise<RemoteMetricsResult> => {
  const endpoint = process.env.METRICS_API_URL;
  let baseMetrics: Metrics = {
    tradeAmount: 86000,
    verifyAmount: 67000,
    avgVideoViews: 16000,
  };

  if (endpoint) {
    const resp = await fetch(endpoint, {
      headers: {
        ...(process.env.METRICS_API_TOKEN
          ? { Authorization: `Bearer ${process.env.METRICS_API_TOKEN}` }
          : {}),
      },
      cache: "no-store",
    });

    if (!resp.ok) {
      throw new Error(`获取远端数据失败: ${resp.status}`);
    }

    const data = (await resp.json()) as Partial<Metrics>;
    const tradeAmount = toNumber(data.tradeAmount);
    const verifyAmount = toNumber(data.verifyAmount);
    const avgVideoViews = toNumber(data.avgVideoViews);

    if (tradeAmount === null || verifyAmount === null) {
      throw new Error("接口返回字段格式错误，需要: tradeAmount/verifyAmount");
    }

    baseMetrics = {
      tradeAmount,
      verifyAmount,
      avgVideoViews: avgVideoViews ?? baseMetrics.avgVideoViews,
    };
  }

  const douyinResult = await getVideoAnalysisFromDouyin();
  const videoAnalysis = douyinResult?.analysis ?? null;
  const douyinAvgViews = douyinResult?.avgTop10Views ?? null;

  return {
    metrics: {
      tradeAmount: baseMetrics.tradeAmount,
      verifyAmount: baseMetrics.verifyAmount,
      avgVideoViews: douyinAvgViews ?? baseMetrics.avgVideoViews,
    },
    videoAnalysis,
  };
};
