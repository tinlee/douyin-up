#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { loadEnvLocal } from "./load-env-local.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

loadEnvLocal();

const DATABASE_URL = process.env.DATABASE_URL?.trim();
if (!DATABASE_URL) {
  console.error(
    "缺少 DATABASE_URL。\n" +
      "在 Supabase 控制台打开项目后，点顶部工具栏的「Connect / 连接」按钮，在弹窗里选连接方式（迁移常用 Direct connection 或 Session pooler），复制 URI 到 .env.local。\n" +
      "数据库密码：左侧「Database」→「Settings」（不在 Project Settings 里），可查看或 Reset database password。\n" +
      "（URI 需含密码；仅用于本地迁移，勿提交仓库。）"
  );
  process.exit(1);
}

const sqlPath = path.join(root, "supabase", "migrations", "001_level_job_tables.sql");
const sql = readFileSync(sqlPath, "utf-8");

/** node-pg 单次 query 不宜多条语句，按分号拆成逐条执行 */
function splitSqlStatements(source) {
  return source
    .split(/;\s*\n+/g)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.length > 0);
}

/** 去掉块内整行 `--` 注释（迁移里用于分段说明） */
function stripLineComments(chunk) {
  return chunk
    .split(/\r?\n/)
    .filter((line) => {
      const t = line.trim();
      return t.length > 0 && !t.startsWith("--");
    })
    .join("\n")
    .trim();
}

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: DATABASE_URL.includes("localhost") ? undefined : { rejectUnauthorized: false },
});

try {
  await client.connect();
  const statements = splitSqlStatements(sql);
  for (const stmt of statements) {
    const body = stripLineComments(stmt);
    if (!body) continue;
    const text = body.endsWith(";") ? body : `${body};`;
    await client.query(text);
  }
  console.log("✓ 已执行迁移:", sqlPath, `（${statements.length} 条语句）`);
} catch (e) {
  console.error("迁移失败:", e instanceof Error ? e.message : e);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
