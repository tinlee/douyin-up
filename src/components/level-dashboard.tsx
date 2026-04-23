"use client";

import { RollingDigits } from "@/components/rolling-digits";
import type { LevelComparisonResult } from "@/types/level";
import { useCallback, useEffect, useMemo, useState } from "react";

const POLL_INTERVAL_MS = 60_000;

const formatNumber = (value: number) => new Intl.NumberFormat("zh-CN").format(value);

type LevelDashboardProps = {
  initialData: LevelComparisonResult | null;
  initialError: string;
};

export function LevelDashboard({ initialData, initialError }: LevelDashboardProps) {
  const [data, setData] = useState<LevelComparisonResult | null>(initialData);
  const [error, setError] = useState<string>(initialError);
  const [loading, setLoading] = useState(false);
  const [hoveredSlot, setHoveredSlot] = useState<string | null>(null);
  const needUpdateCookieTip =
    error.includes("Cookie") || error.includes("cookie") || error.includes("鉴权失败");

  const fetchLevelInfo = useCallback(async () => {
    setLoading(true);

    try {
      const response = await fetch("/api/level-check", { cache: "no-store" });
      const payload = (await response.json()) as
        | LevelComparisonResult
        | {
            error: string;
          };

      if (!response.ok || "error" in payload) {
        throw new Error("error" in payload ? payload.error : "查询失败");
      }

      setData(payload);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "未知错误");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setInterval(() => {
      void fetchLevelInfo();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [fetchLevelInfo]);

  /** 前 20 条内，按「整点小时 + 自然一小时」合计增长取前三 */
  const top20TopGrowthItemIds = useMemo(() => {
    const va = data?.videoAnalysis;
    if (!va) return new Set<string>();

    const scored = va.top20.map((video) => {
      const g = va.growthTop.find((x) => x.itemId === video.itemId);
      const growth = g?.growth ?? 0;
      const naturalGrowth = g?.naturalGrowth ?? 0;
      return {
        itemId: video.itemId,
        score: growth + naturalGrowth,
        growth,
        naturalGrowth,
      };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.growth !== a.growth) return b.growth - a.growth;
      if (b.naturalGrowth !== a.naturalGrowth) return b.naturalGrowth - a.naturalGrowth;
      return a.itemId.localeCompare(b.itemId);
    });

    return new Set(scored.slice(0, 3).map((r) => r.itemId));
  }, [data?.videoAnalysis]);

  const hourlyGrowthChart = useMemo(() => {
    const hourlyGrowth = data?.videoAnalysis?.hourlyGrowth ?? [];
    if (hourlyGrowth.length === 0) {
      return null;
    }

    const width = 900;
    const height = 260;
    const paddingX = 34;
    const paddingTop = 20;
    const paddingBottom = 46;
    const chartWidth = width - paddingX * 2;
    const chartHeight = height - paddingTop - paddingBottom;
    const stepX = chartWidth / Math.max(hourlyGrowth.length - 1, 1);
    const maxGrowth = Math.max(...hourlyGrowth.map((x) => x.growth), 1);
    const yTicks = 4;

    const points = hourlyGrowth.map((slot, i) => {
      const x = paddingX + i * stepX;
      const y = paddingTop + chartHeight - (slot.growth / maxGrowth) * chartHeight;
      return { ...slot, x, y };
    });

    const path = points
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
      .join(" ");

    const areaPath = `${path} L${(paddingX + chartWidth).toFixed(2)},${(paddingTop + chartHeight).toFixed(
      2
    )} L${paddingX.toFixed(2)},${(paddingTop + chartHeight).toFixed(2)} Z`;

    const maxPoint = points.reduce((prev, cur) => (cur.growth > prev.growth ? cur : prev), points[0]!);

    return {
      width,
      height,
      paddingX,
      paddingTop,
      chartHeight,
      chartWidth,
      maxGrowth,
      yTicks,
      points,
      path,
      areaPath,
      maxPoint,
    };
  }, [data?.videoAnalysis?.hourlyGrowth]);

  const activeChartPoint = useMemo(() => {
    if (!hourlyGrowthChart || !hoveredSlot) return null;
    return hourlyGrowthChart.points.find((point) => point.slot === hoveredSlot) ?? null;
  }, [hourlyGrowthChart, hoveredSlot]);

  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-5xl flex-col gap-4 px-3 py-4 text-slate-300 sm:gap-5 sm:px-6 sm:py-6">
      <header>
        <h1 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
          抖音等级监控面板
        </h1>
      </header>

      <section className="min-w-0 rounded-xl border border-cyan-500/20 bg-slate-900/50 p-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] backdrop-blur-sm sm:p-4">
        {error && (
          <div className="space-y-1">
            <p className="text-sm text-red-400">接口异常：{error}</p>
            {needUpdateCookieTip && (
              <p className="text-sm font-semibold text-red-300">请更新 Cookie 后重试</p>
            )}
          </div>
        )}
        {!error && data && (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 text-[12px] leading-snug text-slate-500 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span>
                  当前等级：
                  <span className="font-semibold text-cyan-200">
                    {data.currentLevel ? `LV${data.currentLevel}` : "未达到 LV4"}
                  </span>
                </span>
                <span className="hidden text-cyan-500/40 sm:inline" aria-hidden>
                  |
                </span>
                <span>
                  下一目标等级：
                  <span className="font-semibold text-cyan-200">
                    {data.nextLevel ? `LV${data.nextLevel}` : "已达最高等级 LV8"}
                  </span>
                </span>
              </div>
              <span className="inline-flex w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 tabular-nums text-slate-400 sm:w-auto">
                <span className="min-w-0 break-words">
                  最近检查时间：{new Date(data.checkedAt).toLocaleString("zh-CN")}
                </span>
                {loading ? (
                  <span
                    className="inline-flex shrink-0 items-center"
                    aria-busy="true"
                    aria-label="正在更新数据"
                    title="正在更新"
                  >
                    <span
                      className="size-3.5 animate-spin rounded-full border-2 border-cyan-500/25 border-t-cyan-400 sm:size-3"
                      aria-hidden
                    />
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void fetchLevelInfo()}
                  disabled={loading}
                  className="inline-flex min-h-9 min-w-[3.25rem] shrink-0 items-center justify-center rounded border border-cyan-500/35 bg-slate-900/70 px-3 text-[11px] font-medium text-cyan-200 transition hover:border-cyan-400/55 hover:bg-slate-800/80 active:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 sm:min-h-0 sm:min-w-0 sm:px-2 sm:py-0.5"
                  title="手动刷新"
                >
                  刷新
                </button>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="relative overflow-hidden rounded-xl border border-cyan-400/35 bg-gradient-to-b from-slate-800/95 to-slate-950 p-3 shadow-[0_0_0_1px_rgba(34,211,238,0.12),0_12px_40px_-12px_rgba(34,211,238,0.45),inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-cyan-400/20 sm:p-4">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent"
                  aria-hidden
                />
                <p className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300/90">
                  平均视频播放量
                </p>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white drop-shadow-[0_0_20px_rgba(34,211,238,0.35)] sm:text-2xl">
                  <RollingDigits value={formatNumber(data.currentMetrics.avgVideoViews)} />
                </p>
              </div>
              <div className="relative overflow-hidden rounded-xl border border-cyan-400/35 bg-gradient-to-b from-slate-800/95 to-slate-950 p-3 shadow-[0_0_0_1px_rgba(34,211,238,0.12),0_12px_40px_-12px_rgba(34,211,238,0.45),inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-cyan-400/20 sm:p-4">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent"
                  aria-hidden
                />
                <p className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300/90">
                  平均视频播放量缺口
                </p>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white drop-shadow-[0_0_20px_rgba(34,211,238,0.35)] sm:text-2xl">
                  <RollingDigits
                    value={
                      data.nextLevelGap
                        ? formatNumber(data.nextLevelGap.avgVideoViews)
                        : "—"
                    }
                  />
                </p>
              </div>
              <div className="relative overflow-hidden rounded-xl border border-cyan-400/35 bg-gradient-to-b from-slate-800/95 to-slate-950 p-3 shadow-[0_0_0_1px_rgba(34,211,238,0.12),0_12px_40px_-12px_rgba(34,211,238,0.45),inset_0_1px_0_0_rgba(255,255,255,0.12)] ring-1 ring-cyan-400/20 sm:p-4">
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/80 to-transparent"
                  aria-hidden
                />
                <p className="text-[11px] font-semibold uppercase tracking-widest text-cyan-300/90">
                  预计还需要 6000+ 视频
                </p>
                <p className="mt-1.5 text-xl font-bold tabular-nums tracking-tight text-white drop-shadow-[0_0_20px_rgba(34,211,238,0.35)] sm:text-2xl">
                  {typeof data.nextLevelGap?.need6000PlusVideos === "number" ? (
                    <>
                      <RollingDigits
                        value={formatNumber(data.nextLevelGap.need6000PlusVideos)}
                      />
                      <span className="ml-0.5">个</span>
                    </>
                  ) : (
                    "—"
                  )}
                </p>
              </div>
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              视频逻辑：接口获取前 20 条，等级判定只统计前 10 条平均播放量。
            </p>

            {data.videoAnalysis && (
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="min-w-0 rounded-lg border border-cyan-500/12 bg-slate-950/40 p-2 text-sm text-slate-300 sm:p-3">
                  <p className="font-medium text-slate-100">前 20 条视频列表（双口径增长）</p>
                  <div className="-mx-2 mt-2 overflow-x-auto overscroll-x-contain px-2 [-webkit-overflow-scrolling:touch] sm:mx-0 sm:px-0">
                    <table className="w-full min-w-[600px] text-left text-xs sm:min-w-full">
                      <thead className="bg-slate-800/90 text-[12px] text-slate-400">
                        <tr>
                          <th className="px-2 py-1.5 font-medium">#</th>
                          <th className="px-2 py-1.5 font-medium">标题</th>
                          <th className="px-2 py-1.5 font-medium">发布日期</th>
                          <th className="px-2 py-1.5 font-medium">当前播放量</th>
                          <th className="px-2 py-1.5 font-medium">整点小时</th>
                          <th className="px-2 py-1.5 font-medium">自然一小时</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.videoAnalysis.top20.map((video, index) => {
                          const growthItem = data.videoAnalysis?.growthTop.find(
                            (item) => item.itemId === video.itemId
                          );
                          const growth = growthItem?.growth ?? 0;
                          const naturalGrowth = growthItem?.naturalGrowth ?? 0;

                          return (
                            <tr
                              key={video.itemId}
                              className="border-t border-slate-700/60 hover:bg-cyan-500/[0.04]"
                            >
                              <td className="px-2 py-1.5 text-slate-500">{index + 1}</td>
                              <td className="max-w-[11rem] truncate px-2 py-1.5 text-slate-200 sm:max-w-[220px]">
                                {top20TopGrowthItemIds.has(video.itemId) ? "📈 " : ""}
                                {video.playCount > 6000 ? "🔥 " : ""}
                                {video.title}
                              </td>
                              <td className="px-2 py-1.5 whitespace-nowrap tabular-nums text-slate-400">
                                {video.publishDate ?? "—"}
                              </td>
                              <td className="px-2 py-1.5 tabular-nums text-cyan-100/90">
                                {formatNumber(video.playCount)}
                              </td>
                              <td className="px-2 py-1.5 tabular-nums text-emerald-300/90">
                                +{formatNumber(growth)}
                              </td>
                              <td className="px-2 py-1.5 tabular-nums text-sky-300/90">
                                +{formatNumber(naturalGrowth)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="min-w-0 rounded-lg border border-cyan-500/12 bg-slate-950/40 p-2 text-sm text-slate-300 sm:p-3">
                  <p className="font-medium text-slate-100">NEW 榜单（双口径增长）</p>
                  <div className="-mx-2 mt-2 overflow-x-auto overscroll-x-contain px-2 [-webkit-overflow-scrolling:touch] sm:mx-0 sm:px-0">
                    <table className="w-full min-w-[600px] text-left text-xs sm:min-w-full">
                      <thead className="bg-slate-800/90 text-[12px] text-slate-400">
                        <tr>
                          <th className="px-2 py-1.5 font-medium">#</th>
                          <th className="px-2 py-1.5 font-medium">标题</th>
                          <th className="px-2 py-1.5 font-medium">发布日期</th>
                          <th className="px-2 py-1.5 font-medium">当前播放量</th>
                          <th className="px-2 py-1.5 font-medium">整点小时</th>
                          <th className="px-2 py-1.5 font-medium">自然一小时</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.videoAnalysis.newTop10.map((video, index) => {
                            const growthItem = data.videoAnalysis?.growthTop.find(
                              (item) => item.itemId === video.itemId
                            );
                            const growth = growthItem?.growth ?? 0;
                            const naturalGrowth = growthItem?.naturalGrowth ?? 0;

                            return (
                              <tr
                                key={video.itemId}
                                className="border-t border-slate-700/60 hover:bg-cyan-500/[0.04]"
                              >
                                <td className="px-2 py-1.5 text-slate-500">{index + 1}</td>
                                <td className="max-w-[11rem] truncate px-2 py-1.5 text-slate-200 sm:max-w-[220px]">
                                  {video.playCount > 6000 ? "🔥 " : ""}
                                  [NEW] {video.title}
                                </td>
                                <td className="px-2 py-1.5 whitespace-nowrap tabular-nums text-slate-400">
                                  {video.publishDate ?? "—"}
                                </td>
                                <td className="px-2 py-1.5 tabular-nums text-cyan-100/90">
                                  {formatNumber(video.playCount)}
                                </td>
                                <td className="px-2 py-1.5 tabular-nums text-emerald-300/90">
                                  +{formatNumber(growth)}
                                </td>
                                <td className="px-2 py-1.5 tabular-nums text-sky-300/90">
                                  +{formatNumber(naturalGrowth)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {data.videoAnalysis && hourlyGrowthChart && (
              <div className="min-w-0 rounded-lg border border-cyan-500/12 bg-slate-950/40 p-2 text-sm text-slate-300 sm:p-3">
                <p className="font-medium text-slate-100">小时增长趋势（0-1 到 23-24）</p>
                <div className="mt-2 overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
                  <svg
                    viewBox={`0 0 ${hourlyGrowthChart.width} ${hourlyGrowthChart.height}`}
                    className="h-auto w-full max-w-full touch-manipulation"
                    role="img"
                    aria-label="小时增长折线图"
                    onPointerLeave={() => setHoveredSlot(null)}
                  >
                    {Array.from({ length: hourlyGrowthChart.yTicks + 1 }, (_, tick) => {
                      const value =
                        (hourlyGrowthChart.maxGrowth / hourlyGrowthChart.yTicks) *
                        (hourlyGrowthChart.yTicks - tick);
                      const y =
                        hourlyGrowthChart.paddingTop +
                        (hourlyGrowthChart.chartHeight / hourlyGrowthChart.yTicks) * tick;
                      return (
                        <g key={`y-${tick}`}>
                          <line
                            x1={hourlyGrowthChart.paddingX}
                            y1={y}
                            x2={hourlyGrowthChart.paddingX + hourlyGrowthChart.chartWidth}
                            y2={y}
                            stroke="rgba(148,163,184,0.2)"
                            strokeDasharray="4 4"
                            strokeWidth="1"
                          />
                          <text
                            x={hourlyGrowthChart.paddingX - 10}
                            y={y + 4}
                            textAnchor="end"
                            fill="rgba(148,163,184,0.75)"
                            fontSize="11"
                          >
                            {formatNumber(Math.round(value))}
                          </text>
                        </g>
                      );
                    })}

                    <path d={hourlyGrowthChart.areaPath} fill="rgba(34,211,238,0.14)" />
                    <path
                      d={hourlyGrowthChart.path}
                      fill="none"
                      stroke="rgba(56,189,248,0.95)"
                      strokeWidth="2.5"
                    />

                    {hourlyGrowthChart.points.map((point, index) => {
                      const hitStartX =
                        index === 0
                          ? hourlyGrowthChart.paddingX
                          : (hourlyGrowthChart.points[index - 1]!.x + point.x) / 2;
                      const hitEndX =
                        index === hourlyGrowthChart.points.length - 1
                          ? hourlyGrowthChart.paddingX + hourlyGrowthChart.chartWidth
                          : (point.x + hourlyGrowthChart.points[index + 1]!.x) / 2;
                      const isActive = activeChartPoint?.slot === point.slot;

                      return (
                        <rect
                          key={`hover-${point.slot}`}
                          x={hitStartX}
                          y={hourlyGrowthChart.paddingTop}
                          width={Math.max(hitEndX - hitStartX, 1)}
                          height={hourlyGrowthChart.chartHeight}
                          fill={isActive ? "rgba(34,211,238,0.07)" : "transparent"}
                          className="cursor-pointer"
                          onPointerEnter={() => setHoveredSlot(point.slot)}
                          onPointerDown={(e) => {
                            e.preventDefault();
                            setHoveredSlot(point.slot);
                          }}
                        />
                      );
                    })}

                    {hourlyGrowthChart.points.map((point, index) => {
                      const isPeak = point.slot === hourlyGrowthChart.maxPoint.slot;
                      const isActive = activeChartPoint?.slot === point.slot;
                      return (
                        <g key={point.slot}>
                          <circle
                            cx={point.x}
                            cy={point.y}
                            r={isActive ? 5.6 : isPeak ? 4.6 : 3.2}
                            fill={isPeak ? "rgba(45,212,191,1)" : "rgba(125,211,252,0.95)"}
                            stroke="rgba(2,6,23,0.8)"
                            strokeWidth="1.2"
                          />
                          <text
                            x={point.x}
                            y={hourlyGrowthChart.height - 14}
                            textAnchor="middle"
                            fill="rgba(148,163,184,0.82)"
                            fontSize="10"
                          >
                            {index % 2 === 0 ? point.slot : ""}
                          </text>
                          <title>{`${point.slot}: ${formatNumber(point.growth)}`}</title>
                        </g>
                      );
                    })}

                    {activeChartPoint && (
                      <g pointerEvents="none">
                        <line
                          x1={activeChartPoint.x}
                          y1={hourlyGrowthChart.paddingTop}
                          x2={activeChartPoint.x}
                          y2={hourlyGrowthChart.paddingTop + hourlyGrowthChart.chartHeight}
                          stroke="rgba(34,211,238,0.65)"
                          strokeDasharray="4 3"
                          strokeWidth="1.2"
                        />
                        <line
                          x1={hourlyGrowthChart.paddingX}
                          y1={activeChartPoint.y}
                          x2={hourlyGrowthChart.paddingX + hourlyGrowthChart.chartWidth}
                          y2={activeChartPoint.y}
                          stroke="rgba(34,211,238,0.38)"
                          strokeDasharray="4 3"
                          strokeWidth="1"
                        />
                        <circle
                          cx={activeChartPoint.x}
                          cy={activeChartPoint.y}
                          r={6.8}
                          fill="rgba(34,211,238,0.14)"
                          stroke="rgba(34,211,238,0.5)"
                          strokeWidth="1.2"
                        />
                        <g
                          transform={`translate(${Math.min(
                            Math.max(activeChartPoint.x - 72, hourlyGrowthChart.paddingX + 4),
                            hourlyGrowthChart.paddingX + hourlyGrowthChart.chartWidth - 148
                          )}, ${Math.max(activeChartPoint.y - 52, hourlyGrowthChart.paddingTop + 4)})`}
                        >
                          <rect
                            width="148"
                            height="44"
                            rx="8"
                            fill="rgba(2,6,23,0.88)"
                            stroke="rgba(34,211,238,0.45)"
                            strokeWidth="1"
                          />
                          <text
                            x="10"
                            y="17"
                            fill="rgba(148,163,184,0.95)"
                            fontSize="11"
                          >
                            时段：{activeChartPoint.slot}
                          </text>
                          <text
                            x="10"
                            y="33"
                            fill="rgba(224,242,254,0.98)"
                            fontSize="12"
                            fontWeight="700"
                          >
                            增长：+{formatNumber(activeChartPoint.growth)}
                          </text>
                        </g>
                      </g>
                    )}
                  </svg>
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  峰值时段：{hourlyGrowthChart.maxPoint.slot}（+
                  {formatNumber(hourlyGrowthChart.maxPoint.growth)}）
                </p>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
