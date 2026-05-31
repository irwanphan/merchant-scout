import type { Route } from "./+types/run";
import { ScrapeService } from "~/lib/services/scrape.service";
import { getScrapeQueue } from "~/lib/queue";

/**
 * Trigger satu scrape target.
 *
 * Dipanggil oleh `<RunNowButton />` via `fetcher.Form` (POST). Mengembalikan
 * JSON {@link RunResponse} — tidak redirect — supaya caller bisa update UI
 * inline tanpa pindah halaman.
 *
 * Mode (URL search param `mode`):
 *  - `inline` (default): panggil `ScrapeService.run()` langsung. Tidak butuh
 *    worker BullMQ. Cocok untuk demo & ad-hoc trigger dari UI.
 *  - `queue`: enqueue ke BullMQ. Worker (`npm run worker`) harus running.
 *
 * GET (loader) memberi response yang sama → bisa di-curl untuk debugging.
 */

type Mode = "inline" | "queue";

export type RunResponse =
  | {
      ok: true;
      mode: Mode;
      jobId: number;
      itemsAccepted: number;
      completedAt: number;
    }
  | {
      ok: false;
      mode: Mode;
      error: string;
      completedAt: number;
    };

function pickMode(url: URL): Mode {
  return url.searchParams.get("mode") === "queue" ? "queue" : "inline";
}

async function trigger(targetIdRaw: unknown, mode: Mode): Promise<RunResponse> {
  const targetId = Number(targetIdRaw);
  if (!Number.isFinite(targetId) || targetId <= 0) {
    return { ok: false, mode, error: "Target id tidak valid", completedAt: Date.now() };
  }

  if (mode === "queue") {
    try {
      const queue = getScrapeQueue();
      const job = await queue.add(
        "scrape",
        { targetId, triggeredBy: "manual" },
        { removeOnComplete: 100, removeOnFail: 100, attempts: 2 }
      );
      return {
        ok: true,
        mode,
        jobId: Number(job.id ?? 0),
        itemsAccepted: 0,
        completedAt: Date.now(),
      };
    } catch (err) {
      return {
        ok: false,
        mode,
        error: err instanceof Error ? err.message : String(err),
        completedAt: Date.now(),
      };
    }
  }

  try {
    const result = await ScrapeService.fromEnv().run({
      targetId,
      triggeredBy: "manual",
    });
    return {
      ok: true,
      mode,
      jobId: result.jobId,
      itemsAccepted: result.itemsAccepted,
      completedAt: Date.now(),
    };
  } catch (err) {
    return {
      ok: false,
      mode,
      error: err instanceof Error ? err.message : String(err),
      completedAt: Date.now(),
    };
  }
}

export async function action({ params, request }: Route.ActionArgs): Promise<RunResponse> {
  return trigger(params.targetId, pickMode(new URL(request.url)));
}

export async function loader({ params, request }: Route.LoaderArgs): Promise<RunResponse> {
  return trigger(params.targetId, pickMode(new URL(request.url)));
}
