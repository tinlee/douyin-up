import { LEVEL_REQUIREMENTS } from "@/config/level-requirements";

const formatNumber = (value: number) => new Intl.NumberFormat("zh-CN").format(value);

export function LevelConfigTable() {
  return (
    <section className="min-w-0 rounded-xl border border-cyan-500/20 bg-slate-900/50 p-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] backdrop-blur-sm sm:p-4">
      <h2 className="mb-3 text-base font-semibold text-slate-100">本地等级配置</h2>
      <div className="-mx-2 overflow-x-auto overscroll-x-contain px-2 [-webkit-overflow-scrolling:touch] sm:mx-0 sm:px-0">
        <table className="w-full min-w-[420px] text-left text-sm sm:min-w-full">
          <thead className="bg-slate-800/90 text-[12px] font-medium uppercase tracking-wide text-slate-400">
            <tr>
              <th className="px-3 py-2.5">等级</th>
              <th className="px-3 py-2.5">交易金额</th>
              <th className="px-3 py-2.5">核销金额</th>
              <th className="px-3 py-2.5">平均视频播放量</th>
            </tr>
          </thead>
          <tbody>
            {LEVEL_REQUIREMENTS.map((item) => (
              <tr
                key={item.level}
                className="border-t border-slate-700/60 hover:bg-cyan-500/[0.04]"
              >
                <td className="px-3 py-2 font-medium text-cyan-200">LV{item.level}</td>
                <td className="px-3 py-2 tabular-nums text-slate-200">
                  {formatNumber(item.tradeAmount)}
                </td>
                <td className="px-3 py-2 tabular-nums text-slate-200">
                  {formatNumber(item.verifyAmount)}
                </td>
                <td className="px-3 py-2 tabular-nums text-cyan-100/90">
                  {formatNumber(item.avgVideoViews)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
