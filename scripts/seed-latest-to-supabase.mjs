#!/usr/bin/env node
/**
 * 将 data/level-latest.json 写入 Supabase（level_realtime + level_checks + hourly_growth_slots）。
 * 需 .env.local：NEXT_PUBLIC_SUPABASE_URL、SUPABASE_SERVICE_ROLE_KEY（勿提交）。
 * 每次运行会在 level_checks 追加一条与本地快照相同的记录。
 */
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { loadEnvLocal } from "./load-env-local.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!url || !serviceKey) {
  console.error(
    "缺少 NEXT_PUBLIC_SUPABASE_URL 或 SUPABASE_SERVICE_ROLE_KEY。\n" +
      "在 Supabase：Project Settings → API（或 Data API → Keys）复制 Secret 中的 service_role，写入 .env.local。"
  );
  process.exit(1);
}

const latestPath = path.join(root, "data", "level-latest.json");
if (!existsSync(latestPath)) {
  console.error("未找到", latestPath, "请先跑一次同步生成本地快照，或使用 /api/cron/level-sync。");
  process.exit(1);
}

let result;
try {
  result = JSON.parse(readFileSync(latestPath, "utf-8"));
} catch (e) {
  console.error("解析 level-latest.json 失败:", e instanceof Error ? e.message : e);
  process.exit(1);
}

if (!result || typeof result !== "object" || typeof result.checkedAt !== "string") {
  console.error("level-latest.json 缺少有效 checkedAt 字段。");
  process.exit(1);
}

const checkedAt = result.checkedAt;
const payload = result;

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { error: upsertErr } = await supabase.from("level_realtime").upsert(
  {
    id: 1,
    updated_at: checkedAt,
    checked_at: checkedAt,
    current_level: payload.currentLevel ?? null,
    next_level: payload.nextLevel ?? null,
    trade_amount: Math.round(payload.currentMetrics?.tradeAmount ?? 0),
    verify_amount: Math.round(payload.currentMetrics?.verifyAmount ?? 0),
    avg_video_views: Math.round(payload.currentMetrics?.avgVideoViews ?? 0),
    gap_trade_amount: payload.nextLevelGap ? Math.round(payload.nextLevelGap.tradeAmount ?? 0) : null,
    gap_verify_amount: payload.nextLevelGap ? Math.round(payload.nextLevelGap.verifyAmount ?? 0) : null,
    gap_avg_video_views: payload.nextLevelGap ? Math.round(payload.nextLevelGap.avgVideoViews ?? 0) : null,
    gap_need_6000_plus_videos: payload.nextLevelGap?.need6000PlusVideos ?? null,
  },
  { onConflict: "id" }
);

if (upsertErr) {
  console.error("写入 level_realtime 失败:", upsertErr.message);
  process.exit(1);
}

const { error: insertErr } = await supabase.from("level_checks").insert({
  checked_at: checkedAt,
  result: payload,
});

if (insertErr) {
  console.error("写入 level_checks 失败:", insertErr.message);
  process.exit(1);
}

const hourly = result.videoAnalysis?.hourlyGrowth;
if (Array.isArray(hourly) && hourly.length > 0) {
  const day = checkedAt.slice(0, 10);
  const rows = hourly.map((slot) => ({
    day,
    slot_label: slot.slot,
    growth: Math.round(Number(slot.growth) || 0),
    updated_at: checkedAt,
  }));

  const { error: hgErr } = await supabase.from("hourly_growth_slots").upsert(rows, {
    onConflict: "day,slot_label",
  });

  if (hgErr) {
    console.warn("写入 hourly_growth_slots 警告:", hgErr.message);
  }
}

console.log("✓ 已写入 Supabase：level_realtime（id=1）、level_checks（+1）、hourly_growth_slots（若有）");
console.log("  校验: node scripts/check-supabase.mjs");
