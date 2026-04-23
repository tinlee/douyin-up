"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const MENUS = [
  { href: "/", label: "监控面板" },
  { href: "/level-config", label: "等级配置" },
];

export function AppNav() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-cyan-500/15 bg-slate-950/75 pt-[env(safe-area-inset-top,0px)] backdrop-blur-md">
      <div className="mx-auto flex min-h-11 w-full max-w-5xl items-center gap-2 px-3 sm:min-h-10 sm:px-4">
        <h1 className="mr-1 shrink-0 bg-gradient-to-r from-cyan-200 via-sky-300 to-cyan-400 bg-clip-text text-[11px] font-semibold tracking-wide text-transparent sm:mr-2 sm:text-xs">
          抖音等级查看
        </h1>
        <nav className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-1 sm:justify-start sm:gap-1.5">
          {MENUS.map((menu) => {
            const active = pathname === menu.href;

            return (
              <Link
                key={menu.href}
                href={menu.href}
                className={`rounded-md px-3 py-2 text-xs font-medium transition sm:px-2.5 sm:py-1 ${
                  active
                    ? "border border-cyan-400/35 bg-cyan-500/10 text-cyan-200 shadow-[0_0_16px_-4px_rgba(34,211,238,0.45)]"
                    : "text-slate-400 hover:bg-cyan-500/5 hover:text-cyan-100"
                }`}
              >
                {menu.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
