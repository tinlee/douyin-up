"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
}

function RollingDigit({
  digit,
  staggerMs,
  reducedMotion,
}: {
  digit: number;
  staggerMs: number;
  reducedMotion: boolean;
}) {
  const stripRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    stripRef.current?.classList.add("is-armed");
  }, []);

  return (
    <span className="inline-block h-[1em] min-w-[0.55em] overflow-hidden align-baseline tabular-nums">
      <span
        ref={stripRef}
        className="rolling-digit-strip"
        style={{
          transform: `translate3d(0, ${-digit}em, 0)`,
          ["--roll-delay" as string]: reducedMotion ? "0ms" : `${staggerMs}ms`,
        }}
      >
        {Array.from({ length: 10 }, (_, n) => (
          <span
            key={n}
            className="flex h-[1em] items-center justify-center text-[1em] leading-none"
          >
            {n}
          </span>
        ))}
      </span>
    </span>
  );
}

type RollingDigitsProps = {
  value: string;
  className?: string;
};

/**
 * 将已格式化的数字字符串按位竖向滚动；非数字字符原样展示。value 为「—」时静态展示。
 */
export function RollingDigits({ value, className }: RollingDigitsProps) {
  const reducedMotion = usePrefersReducedMotion();

  if (value === "—") {
    return <span className={className}>—</span>;
  }

  const chars = value.split("");
  const digitCount = chars.filter((c) => /\d/.test(c)).length;

  const nodes: ReactNode[] = [];
  let digitFromLeft = 0;

  for (let i = 0; i < chars.length; i++) {
    const char = chars[i]!;

    if (!/\d/.test(char)) {
      nodes.push(
        <span key={`sep-${i}`} className="tabular-nums">
          {char}
        </span>
      );
      continue;
    }

    const digit = Number.parseInt(char, 10);
    const fromRight = digitCount - 1 - digitFromLeft;
    const staggerMs = digitFromLeft * 48;
    digitFromLeft += 1;

    nodes.push(
      <RollingDigit
        key={`d-${fromRight}`}
        digit={digit}
        staggerMs={staggerMs}
        reducedMotion={reducedMotion}
      />
    );
  }

  return <span className={className}>{nodes}</span>;
}
