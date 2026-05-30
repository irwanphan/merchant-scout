import { and, desc, eq } from "drizzle-orm";
import { db } from "../db";
import {
  listings,
  listingSnapshots,
  marketplaces,
  products,
  scrapeJobs,
  scrapeTargets,
  stores,
  type NewListing,
} from "../db/schema";
import { AdapterRegistry } from "../scraping/adapters/registry";
import { AnomalyRuleSet } from "../scraping/anomaly/rules";
import type { RawListing } from "../scraping/types";

export interface RunScrapeOptions {
  targetId: number;
  triggeredBy: "manual" | "schedule";
}

/**
 * ScrapeService orchestrates: fetch -> normalize -> anomaly check -> persist.
 *
 * SOLID:
 * - SRP: hanya orchestration. Fetching delegasi ke AdapterRegistry,
 *   anomaly delegasi ke AnomalyRuleSet, persistence delegasi ke db.
 * - DIP: dependency di-inject; bisa di-mock untuk testing.
 */
export class ScrapeService {
  constructor(
    private readonly adapters: AdapterRegistry,
    private readonly rules: AnomalyRuleSet
  ) {}

  static fromEnv(): ScrapeService {
    return new ScrapeService(AdapterRegistry.fromEnv(), AnomalyRuleSet.default());
  }

  async run(opts: RunScrapeOptions): Promise<{ jobId: number; itemsAccepted: number }> {
    const target = await db.query.scrapeTargets.findFirst({
      where: eq(scrapeTargets.id, opts.targetId),
      with: {
        product: true,
        marketplace: true,
        store: true,
      },
    });
    if (!target) throw new Error(`Target ${opts.targetId} tidak ditemukan`);
    if (!target.isActive) throw new Error(`Target ${opts.targetId} non-aktif`);

    const [job] = await db
      .insert(scrapeJobs)
      .values({
        targetId: target.id,
        marketplaceId: target.marketplaceId,
        status: "running",
        startedAt: new Date(),
      })
      .returning();

    try {
      const adapter = this.adapters.get(target.marketplace.code);
      const result = await adapter.search({
        keyword: target.keyword,
        storeExternalId: target.store?.externalId ?? null,
        storeSlug: target.store?.slug ?? null,
        maxResults: 60,
      });

      const cohortPrices = result.listings.map((l) => l.price).filter((p) => p > 0);
      const accepted: NewListing[] = [];

      for (const raw of result.listings) {
        const verdict = this.rules.evaluate(raw, {
          product: target.product,
          cohortPrices,
          keyword: target.keyword,
        });
        accepted.push({
          jobId: job.id,
          productId: target.productId,
          marketplaceId: target.marketplaceId,
          storeId: target.storeId ?? (await this.resolveStoreId(target.marketplaceId, raw)),
          externalId: raw.externalId,
          title: raw.title,
          url: raw.url,
          imageUrl: raw.imageUrl ?? null,
          currency: raw.currency ?? "IDR",
          price: raw.price,
          originalPrice: raw.originalPrice ?? null,
          soldCount: raw.soldCount ?? 0,
          rating: raw.rating ?? null,
          reviewCount: raw.reviewCount ?? 0,
          stock: raw.stock ?? null,
          location: raw.location ?? null,
          raw: raw.raw ?? null,
          titleSimilarity: verdict.titleSimilarity ?? null,
          isAnomaly: verdict.isAnomaly,
          anomalyReason: verdict.reason ?? null,
        });
      }

      if (accepted.length > 0) {
        const inserted = await db
          .insert(listings)
          .values(accepted)
          .onConflictDoUpdate({
            target: [listings.marketplaceId, listings.externalId],
            set: {
              price: accepted[0]?.price,
              soldCount: accepted[0]?.soldCount,
              isAnomaly: accepted[0]?.isAnomaly,
              anomalyReason: accepted[0]?.anomalyReason,
              titleSimilarity: accepted[0]?.titleSimilarity,
              seenAt: new Date(),
            },
          })
          .returning({ id: listings.id });

        if (inserted.length > 0) {
          await db.insert(listingSnapshots).values(
            accepted.map((a, i) => ({
              listingId: inserted[i]?.id ?? inserted[0].id,
              price: a.price,
              originalPrice: a.originalPrice ?? null,
              soldCount: a.soldCount ?? 0,
              stock: a.stock ?? null,
              rating: a.rating ?? null,
              reviewCount: a.reviewCount ?? 0,
              isAnomaly: a.isAnomaly ?? false,
              anomalyReason: a.anomalyReason ?? null,
            }))
          );
        }
      }

      await db
        .update(scrapeJobs)
        .set({
          status: result.warnings.length > 0 && accepted.length === 0 ? "failed" : "succeeded",
          finishedAt: new Date(),
          itemsFound: result.listings.length,
          itemsAccepted: accepted.length,
          meta: { warnings: result.warnings, strategyUsed: result.strategyUsed },
        })
        .where(eq(scrapeJobs.id, job.id));

      await db
        .update(scrapeTargets)
        .set({ lastRunAt: new Date() })
        .where(eq(scrapeTargets.id, target.id));

      return { jobId: job.id, itemsAccepted: accepted.length };
    } catch (err) {
      await db
        .update(scrapeJobs)
        .set({
          status: "failed",
          finishedAt: new Date(),
          error: err instanceof Error ? err.message : String(err),
        })
        .where(eq(scrapeJobs.id, job.id));
      throw err;
    }
  }

  private async resolveStoreId(
    marketplaceId: number,
    raw: RawListing
  ): Promise<number | null> {
    if (!raw.storeExternalId) return null;
    const existing = await db.query.stores.findFirst({
      where: and(eq(stores.marketplaceId, marketplaceId), eq(stores.externalId, raw.storeExternalId)),
    });
    if (existing) return existing.id;
    const [created] = await db
      .insert(stores)
      .values({
        marketplaceId,
        externalId: raw.storeExternalId,
        name: raw.storeName ?? raw.storeExternalId,
        tier: "unverified",
        isActive: false,
      })
      .returning({ id: stores.id });
    return created?.id ?? null;
  }
}

export async function getRecentJobs(limit = 50) {
  return db.query.scrapeJobs.findMany({
    orderBy: [desc(scrapeJobs.createdAt)],
    limit,
    with: { marketplace: true, target: { with: { product: true } } },
  });
}
