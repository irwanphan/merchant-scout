import { z } from "zod";
import type { Route } from "./+types/import";
import { db } from "~/lib/db";
import type { StoreTier } from "~/lib/constants";
import { StoreImporterRegistry } from "~/lib/scraping/store-import/registry";

const schema = z.object({
  url: z.string().url("URL tidak valid"),
});

export interface StoreImportResponse {
  ok: boolean;
  error?: string;
  warnings?: string[];
  data?: {
    marketplaceId: number | null;
    marketplaceCode: string;
    name: string | null;
    externalId: string | null;
    slug: string | null;
    url: string;
    tier: StoreTier;
    imageUrl: string | null;
    location: string | null;
    description: string | null;
    strategyUsed: "direct" | "zenrows";
  };
}

export async function action({ request }: Route.ActionArgs): Promise<StoreImportResponse> {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Input invalid" };
  }

  const registry = StoreImporterRegistry.fromEnv();
  const importer = registry.resolve(parsed.data.url);
  if (!importer) {
    return {
      ok: false,
      error: `Marketplace belum didukung untuk store. Sementara hanya: ${registry
        .supportedHosts()
        .join(", ")}`,
    };
  }

  let imported;
  try {
    imported = await importer.fetch(parsed.data.url);
  } catch (err) {
    return {
      ok: false,
      error: `Gagal fetch: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const marketplace = await db.query.marketplaces.findFirst({
    where: (m, { eq }) => eq(m.code, imported.marketplace),
  });

  return {
    ok: true,
    warnings: imported.warnings,
    data: {
      marketplaceId: marketplace?.id ?? null,
      marketplaceCode: imported.marketplace,
      name: imported.name ?? null,
      externalId: imported.externalId ?? imported.slug ?? null,
      slug: imported.slug ?? null,
      url: imported.sourceUrl,
      tier: imported.tier ?? "regular",
      imageUrl: imported.imageUrl ?? null,
      location: imported.location ?? null,
      description: imported.description ?? null,
      strategyUsed: imported.strategyUsed,
    },
  };
}
