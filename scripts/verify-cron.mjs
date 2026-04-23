#!/usr/bin/env node
import { loadEnvLocal } from "./load-env-local.mjs";

loadEnvLocal();

const base = (process.env.VERIFY_CRON_BASE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const url = `${base}/api/cron/level-sync`;
const secret = process.env.CRON_SECRET?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!secret) {
  console.error("缺少 CRON_SECRET（写入 .env.local，与 Cron 请求头一致）");
  process.exit(1);
}
if (!serviceKey) {
  console.error("缺少 SUPABASE_SERVICE_ROLE_KEY（Cron 写入数据库必需）");
  process.exit(1);
}

console.log("请求:", url);

const res = await fetch(url, {
  headers: { Authorization: `Bearer ${secret}` },
});

const text = await res.text();
let body;
try {
  body = JSON.parse(text);
} catch {
  body = text;
}

console.log("HTTP", res.status);
console.log(JSON.stringify(body, null, 2));

if (!res.ok) process.exit(1);
if (body && typeof body === "object" && body.ok === false) process.exit(1);
