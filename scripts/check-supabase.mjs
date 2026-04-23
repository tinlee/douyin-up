#!/usr/bin/env node
import { createClient } from "@supabase/supabase-js";
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

if (!url || !key) {
  console.error("未配置 NEXT_PUBLIC_SUPABASE_URL 或 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  process.exit(1);
}

const supabase = createClient(url, key);

const latest = await supabase
  .from("level_realtime")
  .select("id,checked_at,trade_amount,verify_amount,avg_video_views")
  .eq("id", 1)
  .maybeSingle();
const checks = await supabase.from("level_checks").select("id", { count: "exact", head: true });

console.log("Supabase URL:", url);
console.log(
  "level_realtime:",
  latest.error
    ? `失败 — ${latest.error.message}`
    : latest.data
      ? "可读（level_realtime 有行）"
      : "可读（尚无数据，需先跑 Cron 写入）"
);
console.log(
  "level_checks:",
  checks.error ? `失败 — ${checks.error.message}` : `可读（当前约 ${checks.count ?? 0} 条）`
);

if (latest.error || checks.error) process.exit(1);
