import { z } from "zod";
import type { Route } from "./+types/import";
import { db } from "~/lib/db";
import { ProductImporterRegistry } from "~/lib/scraping/product-import/registry";
import { slugify } from "~/lib/utils";

const schema = z.object({
  url: z.string().url("URL tidak valid"),
});

export interface ImportResponse {
  ok: boolean;
  error?: string;
  warnings?: string[];
  data?: {
    name: string | null;
    sku: string | null;
    variant: string | null;
    keywords: string;
    referencePrice: number | null;
    minPrice: number | null;
    maxPrice: number | null;
    imageUrl: string | null;
    brandId: number | null;
    brandName: string | null;
    categoryId: number | null;
    categoryName: string | null;
    storeName: string | null;
    storeSlug: string | null;
    marketplace: string;
    strategyUsed: "direct" | "zenrows";
  };
}

export async function action({ request }: Route.ActionArgs): Promise<ImportResponse> {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Input invalid" };
  }

  const registry = ProductImporterRegistry.fromEnv();
  const importer = registry.resolve(parsed.data.url);
  if (!importer) {
    return {
      ok: false,
      error: `Marketplace belum didukung. Sementara hanya: ${registry.supportedHosts().join(", ")}`,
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

  const [brandRows, categoryRows] = await Promise.all([
    db.query.brands.findMany(),
    db.query.productCategories.findMany(),
  ]);

  const brandMatch = matchBrand(brandRows, imported.brandName);
  const categoryMatch = matchCategory(categoryRows, imported.categoryHint);

  const guard = priceGuard(imported.price);

  return {
    ok: true,
    warnings: imported.warnings,
    data: {
      name: imported.name ?? null,
      sku:
        imported.sku ??
        suggestSku(
          brandMatch?.name ?? imported.brandName,
          imported.name,
          imported.externalId ?? extractSlugFromUrl(parsed.data.url)
        ),
      variant: null,
      keywords: buildKeywords(imported.name, imported.brandName),
      referencePrice: imported.price ?? null,
      minPrice: guard.min,
      maxPrice: guard.max,
      imageUrl: imported.imageUrl ?? null,
      brandId: brandMatch?.id ?? null,
      brandName: imported.brandName ?? null,
      categoryId: categoryMatch?.id ?? null,
      categoryName: imported.categoryHint ?? null,
      storeName: imported.storeName ?? null,
      storeSlug: imported.storeSlug ?? null,
      marketplace: imported.marketplace,
      strategyUsed: imported.strategyUsed,
    },
  };
}

function normalize(s: string | null | undefined): string {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

function matchBrand(
  brands: { id: number; name: string }[],
  brandName: string | null | undefined
): { id: number; name: string } | null {
  if (!brandName) return null;
  const target = normalize(brandName);
  if (!target) return null;
  const exact = brands.find((b) => normalize(b.name) === target);
  if (exact) return exact;
  return (
    brands.find((b) => target.includes(normalize(b.name)) || normalize(b.name).includes(target)) ??
    null
  );
}

function matchCategory(
  categories: { id: number; name: string; slug: string }[],
  hint: string | null | undefined
): { id: number; name: string } | null {
  if (!hint) return null;
  const target = normalize(hint);
  return (
    categories.find(
      (c) =>
        normalize(c.name) === target ||
        target.includes(normalize(c.name)) ||
        normalize(c.name).includes(target)
    ) ?? null
  );
}

function suggestSku(
  brand: string | null | undefined,
  name: string | null | undefined,
  externalId: string | null | undefined
): string | null {
  if (!name && !externalId) return null;
  const brandPart = brand ? slugify(brand).slice(0, 6).toUpperCase() : "TPD";

  if (externalId) {
    const idPart = slugify(externalId).toUpperCase().slice(0, 32);
    if (idPart) return `${brandPart}-${idPart}`;
  }

  if (!name) return null;
  const namePart = slugify(name).replace(/-/g, "").slice(0, 24).toUpperCase();
  return `${brandPart}-${namePart}`;
}

function extractSlugFromUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split("/").filter(Boolean);
    return parts[parts.length - 1] ?? null;
  } catch {
    return null;
  }
}

function buildKeywords(
  name: string | null | undefined,
  brand: string | null | undefined
): string {
  const tokens = new Set<string>();
  if (brand) tokens.add(brand.trim());
  if (name) {
    name
      .split(/[\s,/|]+/)
      .map((t) => t.trim())
      .filter((t) => t.length > 2 && t.length < 24)
      .slice(0, 5)
      .forEach((t) => tokens.add(t));
  }
  return Array.from(tokens).join(", ");
}

function priceGuard(price: number | null | undefined): {
  min: number | null;
  max: number | null;
} {
  if (!price || price <= 0) return { min: null, max: null };
  return {
    min: Math.round(price * 0.7),
    max: Math.round(price * 1.5),
  };
}
