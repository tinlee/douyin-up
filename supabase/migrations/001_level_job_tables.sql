-- 抖音等级监控：定时任务写入 + 前端/API 读取
-- 在 Supabase SQL Editor 执行本文件，或通过 supabase db push

-- 实时结果（单行，平铺字段）
-- 兼容历史：若旧表 level_latest 存在则重命名为 level_realtime，并把 result JSON 回填到平铺列
do $$
begin
  if to_regclass('public.level_realtime') is null and to_regclass('public.level_latest') is not null then
    alter table public.level_latest rename to level_realtime;
  end if;
end $$;

create table if not exists public.level_realtime (
  id integer primary key check (id = 1),
  updated_at timestamptz not null default now(),
  checked_at timestamptz not null default now(),
  current_level integer,
  next_level integer,
  trade_amount bigint not null default 0,
  verify_amount bigint not null default 0,
  avg_video_views bigint not null default 0,
  gap_trade_amount bigint,
  gap_verify_amount bigint,
  gap_avg_video_views bigint,
  gap_need_6000_plus_videos integer
);

alter table public.level_realtime add column if not exists checked_at timestamptz not null default now();
alter table public.level_realtime add column if not exists current_level integer;
alter table public.level_realtime add column if not exists next_level integer;
alter table public.level_realtime add column if not exists trade_amount bigint not null default 0;
alter table public.level_realtime add column if not exists verify_amount bigint not null default 0;
alter table public.level_realtime add column if not exists avg_video_views bigint not null default 0;
alter table public.level_realtime add column if not exists gap_trade_amount bigint;
alter table public.level_realtime add column if not exists gap_verify_amount bigint;
alter table public.level_realtime add column if not exists gap_avg_video_views bigint;
alter table public.level_realtime add column if not exists gap_need_6000_plus_videos integer;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'level_realtime'
      and column_name = 'result'
  ) then
    update public.level_realtime
    set
      checked_at = coalesce((result->>'checkedAt')::timestamptz, updated_at, now()),
      current_level = nullif(result->>'currentLevel', '')::integer,
      next_level = nullif(result->>'nextLevel', '')::integer,
      trade_amount = coalesce((result->'currentMetrics'->>'tradeAmount')::bigint, trade_amount),
      verify_amount = coalesce((result->'currentMetrics'->>'verifyAmount')::bigint, verify_amount),
      avg_video_views = coalesce((result->'currentMetrics'->>'avgVideoViews')::bigint, avg_video_views),
      gap_trade_amount = (result->'nextLevelGap'->>'tradeAmount')::bigint,
      gap_verify_amount = (result->'nextLevelGap'->>'verifyAmount')::bigint,
      gap_avg_video_views = (result->'nextLevelGap'->>'avgVideoViews')::bigint,
      gap_need_6000_plus_videos = (result->'nextLevelGap'->>'need6000PlusVideos')::integer
    where result is not null;

    alter table public.level_realtime drop column result;
  end if;
end $$;

-- 历史检查记录（追加）
create table if not exists public.level_checks (
  id uuid primary key default gen_random_uuid(),
  checked_at timestamptz not null,
  result jsonb not null
);

create index if not exists level_checks_checked_at_desc_idx
  on public.level_checks (checked_at desc);

-- 当日各小时槽增长（便于单独查询/图表；与 result 内 hourlyGrowth 一致）
create table if not exists public.hourly_growth_slots (
  day date not null,
  slot_label text not null,
  growth bigint not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day, slot_label)
);

-- RLS：匿名（Publishable key）只读；写入由 service_role 在服务端 Cron 完成（绕过 RLS）
alter table public.level_realtime enable row level security;
alter table public.level_checks enable row level security;
alter table public.hourly_growth_slots enable row level security;

drop policy if exists "Allow public read level_realtime" on public.level_realtime;
create policy "Allow public read level_realtime"
  on public.level_realtime for select
  using (true);

drop policy if exists "Allow public read level_checks" on public.level_checks;
create policy "Allow public read level_checks"
  on public.level_checks for select
  using (true);

drop policy if exists "Allow public read hourly_growth_slots" on public.hourly_growth_slots;
create policy "Allow public read hourly_growth_slots"
  on public.hourly_growth_slots for select
  using (true);

comment on table public.level_realtime is '最新一次 level-check 平铺字段（实时表）';
comment on table public.level_checks is '每次定时同步追加的快照';
comment on table public.hourly_growth_slots is '按日 + 时段标签的小时增长，与快照内 hourlyGrowth 同步';
