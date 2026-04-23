import { LevelConfigTable } from "@/components/level-config-table";

export default function LevelConfigPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full min-w-0 max-w-5xl flex-col gap-4 px-3 py-4 text-slate-300 sm:gap-5 sm:px-6 sm:py-6">
      <header>
        <h1 className="text-base font-semibold tracking-tight text-slate-100 sm:text-lg">等级配置</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          本页面展示本地等级阈值配置（4-8 级）。
        </p>
      </header>
      <LevelConfigTable />
    </main>
  );
}
