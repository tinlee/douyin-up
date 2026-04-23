# 抖音等级查看

基于 Next.js 的等级监控面板，支持：

- 指标拉取（交易金额、核销金额、平均播放量）
- 抖音视频分析（TOP20、NEW10、增长榜、小时增长）
- Supabase 持久化（实时表 + 历史表）
- Vercel Cron 定时同步

当前支持等级：`4 / 5 / 6 / 7 / 8`。

## 功能概览

- 首页展示当前等级、下一目标等级与差距
- 每 60 秒轮询 `GET /api/level-check`
- `GET /api/level-history` 查询历史快照
- `GET /api/cron/level-sync` 执行一次全量同步（需 `CRON_SECRET`）
- 支持本地 JSON 兜底（数据库暂无快照时回退）

## 快速开始

```bash
npm install
cp .env.example .env.local
npm run dev
```

访问 [http://localhost:3000](http://localhost:3000)。

## 环境变量

请在 `.env.local` 配置：

### 基础与抖音

- `METRICS_API_URL`：业务指标接口（可空，空时使用内置演示值）
- `METRICS_API_TOKEN`：可选，Bearer Token
- `DOUYIN_ITEM_LIST_URL`：抖音创作者视频列表 URL（前20）
- `DOUYIN_LATEST10_URL`：抖音最新10条 URL（NEW）
- `DOUYIN_COOKIE`：抖音接口 Cookie
- `DOUYIN_X_SECSDK_CSRF_TOKEN`：可选 csrf token
- `DOUYIN_REFERER` / `DOUYIN_USER_AGENT`：请求头参数

### Supabase

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`（或兼容 `NEXT_PUBLIC_SUPABASE_ANON_KEY`）
- `SUPABASE_SERVICE_ROLE_KEY`（仅服务端使用，绝不能 `NEXT_PUBLIC_`）
- `DATABASE_URL`（仅本地迁移用）
- `CRON_SECRET`（Cron 路由鉴权）
- `LEVEL_PERSIST_LOCAL=true|false`（是否同时写 `data/*.json`）

## 数据库结构（Supabase）

迁移文件：`supabase/migrations/001_level_job_tables.sql`

### `public.level_realtime`（实时单行平铺表）

主键固定 `id = 1`，当前只保留最新一条实时结果。

| 字段名 | 类型 | 说明 |
|---|---|---|
| `id` | `integer` | 主键，固定为 `1` |
| `updated_at` | `timestamptz` | 记录写入更新时间 |
| `checked_at` | `timestamptz` | 本次业务检查时间 |
| `current_level` | `integer` | 当前等级（4-8，可空） |
| `next_level` | `integer` | 下一目标等级（4-8，可空） |
| `trade_amount` | `bigint` | 当前交易金额 |
| `verify_amount` | `bigint` | 当前核销金额 |
| `avg_video_views` | `bigint` | 当前平均视频播放量 |
| `gap_trade_amount` | `bigint` | 距下一等级交易金额差值 |
| `gap_verify_amount` | `bigint` | 距下一等级核销金额差值 |
| `gap_avg_video_views` | `bigint` | 距下一等级平均播放差值 |
| `gap_need_6000_plus_videos` | `integer` | 距下一等级还需 6000+ 视频数 |

说明：迁移内置兼容逻辑，会将旧 `level_latest(result jsonb)` 自动迁移到平铺结构（如旧列存在）。

### `public.level_checks`（历史快照表）

每次同步追加一条完整快照，用于历史回溯。

| 字段名 | 类型 | 说明 |
|---|---|---|
| `id` | `uuid` | 主键，`gen_random_uuid()` |
| `checked_at` | `timestamptz` | 本次检查时间 |
| `result` | `jsonb` | 完整结果快照（含视频分析） |

索引：

- `level_checks_checked_at_desc_idx`（`checked_at desc`）

### `public.hourly_growth_slots`（小时增长表）

按“日期 + 时段”保存小时增长（与视频分析中的 `hourlyGrowth` 同步）。

| 字段名 | 类型 | 说明 |
|---|---|---|
| `day` | `date` | 日期（yyyy-mm-dd） |
| `slot_label` | `text` | 时段标签（例如 `9-10`） |
| `growth` | `bigint` | 对应时段增长值 |
| `updated_at` | `timestamptz` | 本行更新时间 |

主键：

- `(day, slot_label)`

### RLS 与权限

- 三张表均启用 RLS。
- 当前策略：`SELECT USING (true)`（Publishable/anon 可读）。
- 写入路径：仅服务端 `SUPABASE_SERVICE_ROLE_KEY`（绕过 RLS）。

## 接口说明

### `GET /api/level-check`

- 优先读取 `level_realtime`
- 若数据库暂无快照，则回退 `data/level-latest.json`
- 不触发远端拉取

### `GET /api/level-history`

- 从 `level_checks` 返回历史数据

### `GET /api/cron/level-sync`

- 鉴权：`Authorization: Bearer <CRON_SECRET>`（也支持 `?secret=`）
- 执行流程：拉取指标 + 抖音分析 -> 写 Supabase ->（可选）写本地 JSON

## 常用命令

```bash
# 本地开发
npm run dev

# 代码检查
npm run lint
npx tsc --noEmit

# 初始化数据库结构（需 DATABASE_URL）
npm run db:init

# 将 data/level-latest.json 推送到数据库（需 service_role）
npm run db:seed:latest

# 验证数据库可读状态
node scripts/check-supabase.mjs

# 验证 Cron 路由（需先启动 dev/start 且配置 CRON_SECRET）
npm run job:verify
```

## 首次上线/本地打通建议流程

1. 在 Supabase 执行迁移 SQL（`db:init` 或 SQL Editor）
2. 配置 `SUPABASE_SERVICE_ROLE_KEY` 与 `CRON_SECRET`
3. 运行一次 `npm run db:seed:latest` 或手动调用 `/api/cron/level-sync`
4. 执行 `node scripts/check-supabase.mjs`，确认 `level_realtime` 有行

## 关键文件

- 等级配置：`src/config/level-requirements.ts`
- 等级计算：`src/lib/level-checker.ts`
- 远端数据聚合：`src/lib/metrics-source.ts`
- 同步任务：`src/lib/run-level-sync.ts`
- DB 仓储层：`src/lib/level-repository.ts`
- 本地文件：`src/lib/local-storage.ts`
- API：`src/app/api/*`
- 首页：`src/app/page.tsx`
- 等级配置页：`src/app/level-config/page.tsx`

## 安全说明

- `SUPABASE_SERVICE_ROLE_KEY`、`DATABASE_URL`、`DOUYIN_COOKIE` 都是敏感信息，禁止提交 Git。
- 如密钥误发或泄露，请立即在 Supabase / 抖音侧轮换或失效处理。
