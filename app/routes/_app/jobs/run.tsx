import { redirect } from "react-router";
import type { Route } from "./+types/run";
import { getScrapeQueue } from "~/lib/queue";

export async function action({ params }: Route.ActionArgs) {
  const targetId = Number(params.targetId);
  if (!Number.isFinite(targetId)) throw new Response("Invalid target id", { status: 400 });
  const queue = getScrapeQueue();
  await queue.add(
    "scrape",
    { targetId, triggeredBy: "manual" },
    { removeOnComplete: 100, removeOnFail: 100, attempts: 2 }
  );
  throw redirect("/jobs");
}

export async function loader({ params }: Route.LoaderArgs) {
  const targetId = Number(params.targetId);
  if (!Number.isFinite(targetId)) throw new Response("Invalid target id", { status: 400 });
  const queue = getScrapeQueue();
  await queue.add(
    "scrape",
    { targetId, triggeredBy: "manual" },
    { removeOnComplete: 100, removeOnFail: 100, attempts: 2 }
  );
  throw redirect("/jobs");
}
