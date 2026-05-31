import { redirect } from "react-router";
import type { Route } from "./+types/run";
import { ScrapeService } from "~/lib/services/scrape.service";
import { getScrapeQueue } from "~/lib/queue";

/**
 * Trigger satu scrape target.
 *
 * Default-nya **inline**: panggil `ScrapeService.run()` langsung → bikin row
 * `scrape_jobs`, fetch dari marketplace, persist listings, lalu redirect ke
 * `/jobs`. Tidak butuh worker BullMQ — cocok untuk demo & ad-hoc trigger
 * dari UI.
 *
 * Tambahkan `?mode=queue` di URL kalau ingin enqueue ke BullMQ (worker
 * harus running). Berguna untuk skenario produksi.
 */

type Mode = "inline" | "queue";

function pickMode(url: URL): Mode {
  return url.searchParams.get("mode") === "queue" ? "queue" : "inline";
}

async function trigger(targetId: number, mode: Mode): Promise<Response> {
  if (!Number.isFinite(targetId) || targetId <= 0) {
    throw new Response("Invalid target id", { status: 400 });
  }

  if (mode === "queue") {
    const queue = getScrapeQueue();
    await queue.add(
      "scrape",
      { targetId, triggeredBy: "manual" },
      { removeOnComplete: 100, removeOnFail: 100, attempts: 2 }
    );
    return redirect("/jobs?queued=1");
  }

  try {
    const result = await ScrapeService.fromEnv().run({
      targetId,
      triggeredBy: "manual",
    });
    return redirect(`/jobs?ran=${result.jobId}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return redirect(`/jobs?error=${encodeURIComponent(msg)}`);
  }
}

export async function loader({ params, request }: Route.LoaderArgs) {
  const targetId = Number(params.targetId);
  const mode = pickMode(new URL(request.url));
  return trigger(targetId, mode);
}

export async function action({ params, request }: Route.ActionArgs) {
  const targetId = Number(params.targetId);
  const mode = pickMode(new URL(request.url));
  return trigger(targetId, mode);
}
