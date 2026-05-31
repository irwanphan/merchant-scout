import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { eq, inArray, like } from "drizzle-orm";

import { db } from "../app/lib/db";
import {
  listingSnapshots,
  listings,
  marketplaces,
  scrapeJobs,
  scrapeTargets,
  stores,
  type Store,
} from "../app/lib/db/schema";
import { StoreImporterRegistry } from "../app/lib/scraping/store-import/registry";
import { ScrapeService } from "../app/lib/services/scrape.service";

/**
 * Seed REAL stores untuk demo end-to-end.
 *
 * Berbeda dengan `seed-listings.ts` yang membuat dealer fiktif + synthetic
 * listings, script ini:
 *   1. Membaca daftar URL toko marketplace (default: `scripts/demo-stores.txt`)
 *      atau positional args.
 *   2. Mengambil metadata toko via `StoreImporterRegistry` (sama dengan UI
 *      /stores/new → tombol "Tarik data") lalu upsert ke tabel `stores`.
 *   3. Membuat `scrape_targets` untuk setiap (produk × store) — produk
 *      di-filter via flag `--brands` (default: semua produk yang punya
 *      `reference_price`).
 *   4. Menjalankan scrape **inline** via `ScrapeService` (tanpa BullMQ /
 *      worker) sehingga `listings`, `listing_snapshots`, dan `scrape_jobs`
 *      langsung terisi dari data Tokopedia asli.
 *
 * Idempoten:
 *   - Stores: `ON CONFLICT (marketplace_id, external_id)` → update metadata.
 *   - Targets: `ON CONFLICT (product_id, marketplace_id, store_id, keyword)`
 *     → set is_active = true.
 *   - Listings: di-handle oleh `ScrapeService.run` yang upsert per externalId.
 *
 * Usage:
 *   npm run demo:seed-real
 *   npm run demo:seed-real -- --file scripts/demo-stores.txt
 *   npm run demo:seed-real -- https://www.tokopedia.com/adata-official
 *   npm run demo:seed-real -- --brands adata,kingston --cleanup
 *   npm run demo:seed-real -- --no-scrape     # cuma import store + bikin target
 */

const DEFAULT_FILE = "scripts/demo-stores.txt";

interface CliOptions {
  file: string;
  urls: string[];
  brandSlugs: string[] | null;
  runScrape: boolean;
  cleanup: boolean;
}

class CliError extends Error {}

function parseArgs(argv: string[]): CliOptions {
  const opts: CliOptions = {
    file: DEFAULT_FILE,
    urls: [],
    brandSlugs: null,
    runScrape: true,
    cleanup: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    switch (arg) {
      case "--file":
      case "-f": {
        const next = argv[++i];
        if (!next) throw new CliError("--file butuh path");
        opts.file = next;
        break;
      }
      case "--brands": {
        const next = argv[++i];
        if (!next) throw new CliError("--brands butuh comma-separated slug, mis. adata,kingston");
        opts.brandSlugs = next
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);
        break;
      }
      case "--no-scrape":
        opts.runScrape = false;
        break;
      case "--cleanup":
        opts.cleanup = true;
        break;
      case "--help":
      case "-h":
        printHelp();
        process.exit(0);
        break;
      default:
        if (arg.startsWith("http://") || arg.startsWith("https://")) {
          opts.urls.push(arg);
        } else {
          throw new CliError(`Argumen tidak dikenal: ${arg}`);
        }
    }
  }

  return opts;
}

function printHelp(): void {
  console.log(`Usage: tsx scripts/seed-real-stores.ts [options] [URL ...]

Options:
  -f, --file <path>     File berisi URL toko (default: ${DEFAULT_FILE}).
                        Satu URL per baris. Baris diawali '#' diabaikan.
  --brands <a,b,...>    Filter produk berdasarkan brand slug
                        (default: semua produk yang punya reference_price).
  --cleanup             Hapus dulu dummy dealer & synthetic listings hasil
                        scripts/seed-listings.ts sebelum import.
  --no-scrape           Hanya import store + bikin scrape_targets, tidak
                        menjalankan scrape inline.
  -h, --help            Tampilkan bantuan ini.
`);
}

async function readUrlsFromFile(filePath: string): Promise<string[]> {
  try {
    const absolute = path.isAbsolute(filePath)
      ? filePath
      : path.resolve(process.cwd(), filePath);
    const raw = await fs.readFile(absolute, "utf8");
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function cleanupLegacySeed(): Promise<void> {
  const legacyJobs = await db
    .select({ id: scrapeJobs.id })
    .from(scrapeJobs)
    .where(eq(scrapeJobs.strategy, "seed"));
  const jobIds = legacyJobs.map((j) => j.id);

  if (jobIds.length > 0) {
    const legacyListings = await db
      .select({ id: listings.id })
      .from(listings)
      .where(inArray(listings.jobId, jobIds));
    const listingIds = legacyListings.map((l) => l.id);
    if (listingIds.length > 0) {
      await db
        .delete(listingSnapshots)
        .where(inArray(listingSnapshots.listingId, listingIds));
      await db.delete(listings).where(inArray(listings.id, listingIds));
    }
    await db.delete(scrapeJobs).where(inArray(scrapeJobs.id, jobIds));
  }

  const deletedStores = await db
    .delete(stores)
    .where(like(stores.externalId, "seed-dealer-%"))
    .returning({ id: stores.id });

  console.log(
    `  ↳ cleanup: ${jobIds.length} job seed, ${deletedStores.length} dummy dealer dihapus`
  );
}

interface ImportSummary {
  store: Store;
  warnings: string[];
}

async function importStoresFromUrls(urls: string[]): Promise<ImportSummary[]> {
  const registry = StoreImporterRegistry.fromEnv();
  const out: ImportSummary[] = [];

  for (const url of urls) {
    console.log(`  · ${url}`);
    const importer = registry.resolve(url);
    if (!importer) {
      console.warn(
        `    ✗ tidak ada importer untuk URL ini (didukung: ${registry.supportedHosts().join(", ")})`
      );
      continue;
    }

    let imported;
    try {
      imported = await importer.fetch(url);
    } catch (err) {
      console.warn(`    ✗ gagal fetch: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    if (imported.warnings.length > 0) {
      for (const w of imported.warnings) console.warn(`    ⚠ ${w}`);
    }

    const marketplace = await db.query.marketplaces.findFirst({
      where: eq(marketplaces.code, imported.marketplace),
    });
    if (!marketplace) {
      console.warn(
        `    ✗ marketplace ${imported.marketplace} belum terdaftar di DB. Jalankan npm run db:seed dulu.`
      );
      continue;
    }

    const externalId = imported.externalId ?? imported.slug;
    if (!externalId) {
      console.warn("    ✗ tidak bisa menentukan externalId/slug dari halaman");
      continue;
    }

    const [row] = await db
      .insert(stores)
      .values({
        marketplaceId: marketplace.id,
        externalId,
        slug: imported.slug ?? null,
        name: imported.name ?? externalId,
        url: imported.sourceUrl,
        tier: imported.tier ?? "regular",
        isActive: true,
        note: imported.description ?? null,
      })
      .onConflictDoUpdate({
        target: [stores.marketplaceId, stores.externalId],
        set: {
          slug: imported.slug ?? null,
          name: imported.name ?? externalId,
          url: imported.sourceUrl,
          tier: imported.tier ?? "regular",
          isActive: true,
          note: imported.description ?? null,
        },
      })
      .returning();

    if (!row) {
      console.warn("    ✗ upsert gagal — tidak ada row di-return");
      continue;
    }

    out.push({ store: row, warnings: imported.warnings });
    console.log(`    ✓ ${row.name} [${row.tier}] via ${imported.strategyUsed}`);
  }

  return out;
}

function buildKeyword(p: {
  name: string;
  variant: string | null;
  keywords: string[];
  brand: { name: string };
}): string {
  if (Array.isArray(p.keywords) && p.keywords.length > 0 && p.keywords[0].trim()) {
    return p.keywords[0].trim();
  }
  const parts = [p.brand.name, p.name, p.variant].filter(Boolean);
  return parts.join(" ").trim();
}

async function ensureScrapeTargets(
  importedStores: Store[],
  brandSlugs: string[] | null
): Promise<number[]> {
  const candidateProducts = await db.query.products.findMany({
    with: { brand: true },
    where: (p, { isNotNull }) => isNotNull(p.referencePrice),
  });

  const products = brandSlugs
    ? candidateProducts.filter((p) => brandSlugs.includes(p.brand.slug.toLowerCase()))
    : candidateProducts;

  if (products.length === 0) {
    if (brandSlugs) {
      throw new CliError(
        `Tidak ada produk dengan reference_price untuk brand: ${brandSlugs.join(", ")}.`
      );
    }
    throw new CliError(
      "Tidak ada produk dengan reference_price. Tambahkan dulu via /products/new."
    );
  }

  console.log(
    `→ ${products.length} produk × ${importedStores.length} store = ${
      products.length * importedStores.length
    } scrape_targets`
  );

  const targetIds: number[] = [];
  for (const product of products) {
    const keyword = buildKeyword(product);
    for (const store of importedStores) {
      const [row] = await db
        .insert(scrapeTargets)
        .values({
          productId: product.id,
          marketplaceId: store.marketplaceId,
          storeId: store.id,
          keyword,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: [
            scrapeTargets.productId,
            scrapeTargets.marketplaceId,
            scrapeTargets.storeId,
            scrapeTargets.keyword,
          ],
          set: { isActive: true },
        })
        .returning({ id: scrapeTargets.id });
      if (row) targetIds.push(row.id);
    }
  }

  return targetIds;
}

async function runScrapeInline(targetIds: number[]): Promise<void> {
  const scrape = ScrapeService.fromEnv();
  let ok = 0;
  let fail = 0;
  let totalAccepted = 0;

  for (const [idx, targetId] of targetIds.entries()) {
    const prefix = `  [${idx + 1}/${targetIds.length}] target=${targetId}`;
    try {
      const res = await scrape.run({ targetId, triggeredBy: "manual" });
      console.log(`${prefix} ✓ jobId=${res.jobId} accepted=${res.itemsAccepted}`);
      ok += 1;
      totalAccepted += res.itemsAccepted;
    } catch (err) {
      console.warn(
        `${prefix} ✗ ${err instanceof Error ? err.message : String(err)}`
      );
      fail += 1;
    }
  }

  console.log(
    `→ Scrape selesai: ${ok} ok / ${fail} gagal, total listing diserap: ${totalAccepted}`
  );
}

async function main(): Promise<void> {
  const opts = parseArgs(process.argv.slice(2));

  let urls = opts.urls;
  if (urls.length === 0) {
    urls = await readUrlsFromFile(opts.file);
  }

  if (opts.cleanup) {
    console.log("→ Cleanup data seed lama (strategy=seed, externalId LIKE 'seed-dealer-%')");
    await cleanupLegacySeed();
  }

  if (urls.length === 0) {
    if (opts.cleanup) {
      console.log(
        "→ Tidak ada URL — selesai setelah cleanup. (Isi scripts/demo-stores.txt untuk import store nyata.)"
      );
      return;
    }
    throw new CliError(
      `Tidak ada URL toko. Supply via argv, atau isi file "${opts.file}" (satu URL per baris, '#' untuk komentar).`
    );
  }
  console.log(`→ ${urls.length} URL store akan di-import`);

  console.log("→ Import metadata toko");
  const imported = await importStoresFromUrls(urls);
  if (imported.length === 0) {
    throw new CliError("Tidak ada store yang berhasil di-import. Cek log di atas.");
  }

  const importedStores = imported.map((i) => i.store);
  const targetIds = await ensureScrapeTargets(importedStores, opts.brandSlugs);
  console.log(`→ ${targetIds.length} scrape_targets siap`);

  if (!opts.runScrape) {
    console.log(
      "→ --no-scrape: skip eksekusi. Trigger nanti lewat tombol di UI atau `npm run schedule:scrape`."
    );
    return;
  }

  console.log("→ Menjalankan scrape inline (tanpa worker BullMQ)…");
  await runScrapeInline(targetIds);

  console.log(
    "→ Selesai. Buka /stores, /listings, /jobs, dan /reports untuk verifikasi."
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    if (err instanceof CliError) {
      console.error(`ERROR: ${err.message}`);
    } else {
      console.error("FAILED:", err);
    }
    process.exit(1);
  });
