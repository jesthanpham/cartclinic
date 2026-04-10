type ScoreRingProps = {
  score: number;
  /** Tighter ring for dense desktop layouts */
  compact?: boolean;
};

export function ScoreRing({ score, compact }: ScoreRingProps) {
  const r = compact ? 36 : 52;
  const vb = compact ? 96 : 120;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, score)) / 100;
  const offset = c * (1 - pct);
  const cx = vb / 2;
  const stroke = compact ? 8 : 10;

  return (
    <div
      className={`relative mx-auto ${compact ? "size-[7.5rem]" : "size-40"}`}
      aria-label={`Overall score ${score}`}
    >
      <svg
        viewBox={`0 0 ${vb} ${vb}`}
        className="size-full -rotate-90"
        aria-hidden
      >
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          className="stroke-muted"
          strokeWidth={stroke}
        />
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          className="stroke-primary transition-[stroke-dashoffset] duration-700 ease-out"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={`font-heading font-semibold tabular-nums tracking-tight ${compact ? "text-3xl" : "text-4xl"}`}
        >
          {score}
        </span>
        <span className="text-xs font-medium tracking-wide text-muted-foreground">Overall</span>
      </div>
    </div>
  );
}
