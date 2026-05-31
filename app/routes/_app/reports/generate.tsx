import { redirect } from "react-router";
import { subDays } from "date-fns";
import { z } from "zod";
import type { Route } from "./+types/generate";
import { getReportQueue } from "~/lib/queue";

const schema = z.object({
  days: z.coerce.number().int().min(1).max(90).optional().default(7),
});

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  const days = parsed.success ? parsed.data.days : 7;

  const periodEnd = new Date();
  const periodStart = subDays(periodEnd, days);

  await getReportQueue().add(
    "weekly",
    {
      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),
    },
    { removeOnComplete: 50, removeOnFail: 50 }
  );

  throw redirect("/reports");
}
