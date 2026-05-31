import "dotenv/config";
import { db } from "../app/lib/db";
import {
  listings,
  listingSnapshots,
  marketplaces,
  products,
  scrapeJobs,
  stores,
  type NewListing,
} from "../app/lib/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { subDays } from "date-fns";

/**
 * Seed dummy listings — untuk testing end-to-end report
 * tanpa harus menunggu adapter scraping konkret jadi.
 *
 * Strategi:
 *  - Cari produk Adata & Kingston yang sudah didaftarkan
 *  - Buat 5 dealer regular fiktif di Tokopedia + assume Official Store untuk Adata/Kingston
 *  - Per produk × dealer: 1 listing normal di sekitar harga referensi
 *  - Sisipkan 3 anomali per produk (below_min, above_max, title_mismatch)
 *  - Semua seenAt tersebar 7 hari terakhir agar report mingguan ambil
 *
 * Idempoten: ON CONFLICT (marketplace_id, external_id) DO NOTHING.
 */

const DEALER_NAMES = [
  { externalId: "seed-dealer-srimulia", name: "Sri Mulia Computer", note: "Dummy dealer A" },
  { externalId: "seed-dealer-bagus", name: "Bagus PC Mart", note: "Dummy dealer B" },
  { externalId: "seed-dealer-jaya", name: "Jaya Komputer Online", note: "Dummy dealer C" },
  { externalId: "seed-dealer-megah", name: "Megah Tech Store", note: "Dummy dealer D" },
  { externalId: "seed-dealer-prima", name: "Prima Digital Shop", note: "Dummy dealer E" },
];

async function seed() {
  console.log("→ Seed dummy listings");

  const tokopedia = await db.query.marketplaces.findFirst({
    where: eq(marketplaces.code, "tokopedia"),
  });
  if (!tokopedia) {
    throw new Error("Marketplace Tokopedia belum ada. Jalankan `npm run db:seed` dulu.");
  }

  // Resolve target produk: ambil produk Adata + Kingston yang punya harga referensi
  const candidateProducts = await db.query.products.findMany({
    with: { brand: true },
    where: (p, { and: a, isNotNull, inArray: arrIn }) => a(isNotNull(p.referencePrice)),
  });
  const targets = candidateProducts.filter(
    (p) => p.brand.slug === "adata" || p.brand.slug === "kingston"
  );

  if (targets.length === 0) {
    throw new Error(
      "Tidak ada produk Adata / Kingston dengan reference_price. Tambahkan dulu di /products/new (pakai import dari URL Tokopedia)."
    );
  }
  console.log(`  produk target: ${targets.length}`);

  // Ensure 5 dummy dealer stores ada untuk Tokopedia
  const dealerRows = [];
  for (const d of DEALER_NAMES) {
    const [row] = await db
      .insert(stores)
      .values({
        marketplaceId: tokopedia.id,
        externalId: d.externalId,
        slug: d.externalId,
        name: d.name,
        tier: "regular",
        isActive: true,
        note: d.note,
      })
      .onConflictDoNothing({
        target: [stores.marketplaceId, stores.externalId],
      })
      .returning();
    const existing =
      row ??
      (await db.query.stores.findFirst({
        where: and(
          eq(stores.marketplaceId, tokopedia.id),
          eq(stores.externalId, d.externalId)
        ),
      }));
    if (existing) dealerRows.push(existing);
  }
  console.log(`  dealer fiktif siap: ${dealerRows.length}`);

  // Per produk: bikin satu synthetic scrape_job dulu agar listings punya jobId
  for (const product of targets) {
    const ref = product.referencePrice ?? 1_000_000;
    const min = product.minPrice ?? ref * 0.7;
    const max = product.maxPrice ?? ref * 1.5;

    const [job] = await db
      .insert(scrapeJobs)
      .values({
        marketplaceId: tokopedia.id,
        status: "succeeded",
        strategy: "seed",
        startedAt: subDays(new Date(), 1),
        finishedAt: subDays(new Date(), 1),
        meta: { source: "seed-listings.ts" },
      })
      .returning();

    const drafts: NewListing[] = [];

    // 5 listing normal dari dealer fiktif: jitter ±10% di sekitar reference
    dealerRows.forEach((dealer, idx) => {
      const jitter = 0.92 + (idx / dealerRows.length) * 0.18; // 0.92 .. 1.10
      const price = Math.round(ref * jitter);
      drafts.push({
        jobId: job.id,
        productId: product.id,
        marketplaceId: tokopedia.id,
        storeId: dealer.id,
        externalId: `seed-${product.sku}-${dealer.externalId}-normal`,
        title: `${product.brand.name} ${product.name} - garansi resmi`,
        url: `https://www.tokopedia.com/${dealer.slug}/${product.sku.toLowerCase()}`,
        currency: "IDR",
        price,
        originalPrice: Math.round(ref * 1.15),
        soldCount: 5 + idx * 12 + Math.floor(Math.random() * 30),
        rating: 4.5 + Math.random() * 0.5,
        reviewCount: 10 + idx * 8,
        stock: 5 + idx * 3,
        location: ["Jakarta Pusat", "Jakarta Utara", "Surabaya", "Bandung", "Tangerang"][idx],
        titleSimilarity: 0.9,
        isAnomaly: false,
        anomalyReason: null,
        seenAt: subDays(new Date(), Math.floor(Math.random() * 7)),
      });
    });

    // Anomali 1: harga jauh di bawah min (scam-like)
    drafts.push({
      jobId: job.id,
      productId: product.id,
      marketplaceId: tokopedia.id,
      storeId: dealerRows[0]?.id ?? null,
      externalId: `seed-${product.sku}-anomaly-cheap`,
      title: `${product.brand.name} ${product.name} - PROMO MURAH BANGET`,
      url: `https://www.tokopedia.com/${dealerRows[0]?.slug ?? "seed"}/cheap-${product.sku}`,
      currency: "IDR",
      price: Math.round(min * 0.5),
      originalPrice: Math.round(ref * 1.2),
      soldCount: 2,
      rating: 3.8,
      reviewCount: 4,
      stock: 99,
      location: "Jakarta Pusat",
      titleSimilarity: 0.85,
      isAnomaly: true,
      anomalyReason: "below_min_guard",
      seenAt: subDays(new Date(), 2),
    });

    // Anomali 2: harga jauh di atas max
    drafts.push({
      jobId: job.id,
      productId: product.id,
      marketplaceId: tokopedia.id,
      storeId: dealerRows[1]?.id ?? null,
      externalId: `seed-${product.sku}-anomaly-expensive`,
      title: `${product.brand.name} ${product.name} - bundle premium`,
      url: `https://www.tokopedia.com/${dealerRows[1]?.slug ?? "seed"}/exp-${product.sku}`,
      currency: "IDR",
      price: Math.round(max * 1.3),
      originalPrice: null,
      soldCount: 1,
      rating: 4.6,
      reviewCount: 3,
      stock: 12,
      location: "Surabaya",
      titleSimilarity: 0.82,
      isAnomaly: true,
      anomalyReason: "above_max_guard",
      seenAt: subDays(new Date(), 3),
    });

    // Anomali 3: title mismatch (judul tidak menyerupai produk)
    drafts.push({
      jobId: job.id,
      productId: product.id,
      marketplaceId: tokopedia.id,
      storeId: dealerRows[2]?.id ?? null,
      externalId: `seed-${product.sku}-anomaly-mismatch`,
      title: `Casing PC Aksesoris Komputer Murah - Hitam`,
      url: `https://www.tokopedia.com/${dealerRows[2]?.slug ?? "seed"}/mismatch-${product.sku}`,
      currency: "IDR",
      price: Math.round(ref * 0.95),
      originalPrice: null,
      soldCount: 22,
      rating: 4.2,
      reviewCount: 11,
      stock: 8,
      location: "Bandung",
      titleSimilarity: 0.15,
      isAnomaly: true,
      anomalyReason: "title_mismatch",
      seenAt: subDays(new Date(), 4),
    });

    // Insert listings (idempotent), lalu insert snapshots untuk tiap listing
    const inserted = await db
      .insert(listings)
      .values(drafts)
      .onConflictDoUpdate({
        target: [listings.marketplaceId, listings.externalId],
        set: {
          price: drafts[0].price,
          seenAt: new Date(),
        },
      })
      .returning({ id: listings.id, externalId: listings.externalId });

    if (inserted.length > 0) {
      await db.insert(listingSnapshots).values(
        inserted.map((row) => {
          const draft = drafts.find((d) => d.externalId === row.externalId)!;
          return {
            listingId: row.id,
            price: draft.price,
            originalPrice: draft.originalPrice ?? null,
            soldCount: draft.soldCount ?? 0,
            stock: draft.stock ?? null,
            rating: draft.rating ?? null,
            reviewCount: draft.reviewCount ?? 0,
            isAnomaly: draft.isAnomaly ?? false,
            anomalyReason: draft.anomalyReason ?? null,
            capturedAt: draft.seenAt ?? new Date(),
          };
        })
      );
    }

    const acceptedCount = drafts.filter((d) => !d.isAnomaly).length;
    await db
      .update(scrapeJobs)
      .set({
        itemsFound: drafts.length,
        itemsAccepted: acceptedCount,
      })
      .where(eq(scrapeJobs.id, job.id));

    console.log(
      `  ✓ ${product.brand.name} ${product.name}: ${drafts.length} listings (${acceptedCount} ok, ${drafts.length - acceptedCount} anomaly)`
    );
  }

  console.log("→ Selesai. Buka /listings dan /reports untuk verifikasi.");
}

async function main() {
  try {
    await seed();
    process.exit(0);
  } catch (err) {
    console.error("FAILED:", err);
    process.exit(1);
  }
}

main();

// dummy to satisfy bundler about unused import — `inArray` available if seed expands
void inArray;
