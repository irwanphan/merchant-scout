import { useEffect, useState } from "react";
import { Link, useFetcher } from "react-router";
import { Button } from "~/components/ui/button";
import type { RunResponse } from "~/routes/_app/jobs/run";

/**
 * Tombol "Run now" untuk satu scrape target.
 *
 * Lifecycle:
 *  1. idle    → tombol enabled, label "Run now".
 *  2. running → tombol disabled, label "Menjalankan…", spinner mini.
 *  3. done    → badge inline (✓/✗) + link "Buka Jobs", tombol masuk cooldown
 *               selama {@link COOLDOWN_MS} sebelum bisa di-trigger lagi.
 *
 * Tidak redirect. Beberapa baris bisa di-trigger bersamaan — masing-masing
 * komponen punya state independen via `useFetcher`.
 *
 * SOLID:
 *  - SRP: hanya urus interaksi tombol + tampilan hasil terakhir.
 *  - OCP: caller boleh override `size`, `variant`, `mode`, `cooldownMs`,
 *    dan menyembunyikan label via `compact`.
 *  - DIP: meng-import tipe `RunResponse` dari route, bukan struct domain
 *    drizzle/db.
 */

const COOLDOWN_MS = 15_000;

export interface RunNowButtonProps {
  targetId: number;
  /** Default "inline". Set "queue" untuk enqueue ke BullMQ (butuh worker). */
  mode?: "inline" | "queue";
  /** Override default cooldown (15 detik). 0 untuk mematikan cooldown. */
  cooldownMs?: number;
  size?: "sm" | "md" | "lg";
  variant?: "primary" | "secondary" | "ghost";
  /** Sembunyikan badge hasil — hanya tombol saja. */
  compact?: boolean;
  /** Label custom untuk state idle. Default "Run now". */
  idleLabel?: string;
}

export function RunNowButton({
  targetId,
  mode = "inline",
  cooldownMs = COOLDOWN_MS,
  size = "sm",
  variant = "secondary",
  compact = false,
  idleLabel = "Run now",
}: RunNowButtonProps) {
  const fetcher = useFetcher<RunResponse>();
  const isRunning = fetcher.state !== "idle";
  const result = !isRunning ? fetcher.data : undefined;

  const completedAt = result?.completedAt ?? null;
  const cooldownLeftMs = useCooldown(completedAt, cooldownMs);
  const inCooldown = cooldownLeftMs > 0;

  const label = isRunning
    ? "Menjalankan…"
    : inCooldown
      ? `Tunggu ${Math.ceil(cooldownLeftMs / 1000)}s`
      : idleLabel;

  const action =
    mode === "queue"
      ? `/jobs/run/${targetId}?mode=queue`
      : `/jobs/run/${targetId}`;

  return (
    <div className="flex items-center justify-end gap-2">
      {!compact && result && <RunResultBadge result={result} />}
      <fetcher.Form method="post" action={action}>
        <Button
          type="submit"
          size={size}
          variant={variant}
          disabled={isRunning || inCooldown}
          aria-busy={isRunning}
        >
          {isRunning && <Spinner />}
          {label}
        </Button>
      </fetcher.Form>
    </div>
  );
}

function useCooldown(completedAt: number | null, cooldownMs: number): number {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!completedAt || cooldownMs <= 0) return;
    const id = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [completedAt, cooldownMs]);

  if (!completedAt || cooldownMs <= 0) return 0;
  return Math.max(0, cooldownMs - (Date.now() - completedAt));
}

function RunResultBadge({ result }: { result: RunResponse }) {
  if (!result.ok) {
    return (
      <span
        className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-danger)]"
        title={result.error}
      >
        <DotIcon className="text-[var(--color-danger)]" />
        Gagal
      </span>
    );
  }

  if (result.mode === "queue") {
    return (
      <Link
        to="/jobs"
        className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 hover:underline"
        title="Job di-enqueue. Pastikan worker running."
      >
        <DotIcon className="text-amber-600" />
        Antrian → Buka Jobs
      </Link>
    );
  }

  return (
    <Link
      to={`/jobs?ran=${result.jobId}`}
      className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-success)] hover:underline"
      title={`Job #${result.jobId} • ${result.itemsAccepted} listing diserap`}
    >
      <DotIcon className="text-[var(--color-success)]" />
      {result.itemsAccepted} listing · Buka Jobs
    </Link>
  );
}

function DotIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-1.5 w-1.5 rounded-full bg-current ${className ?? ""}`}
    />
  );
}

function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-r-transparent"
    />
  );
}
