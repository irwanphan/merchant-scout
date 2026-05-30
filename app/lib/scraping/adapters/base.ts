import type { MarketplaceCode } from "../../constants";
import type { HttpClient } from "../http-client";
import type { MarketplaceAdapter, RawListing, ScrapeContext, ScrapeResult } from "../types";

/**
 * Template Method pattern — turunan implementasi konkret cukup
 * meng-override `searchInternal()`. Logika umum (timing, error handling,
 * warning collection) di-handle di sini.
 */
export abstract class BaseMarketplaceAdapter implements MarketplaceAdapter {
  abstract readonly code: MarketplaceCode;

  constructor(protected readonly http: HttpClient) {}

  async search(ctx: ScrapeContext): Promise<ScrapeResult> {
    const fetchedAt = new Date();
    const warnings: string[] = [];
    let listings: RawListing[] = [];
    let strategyUsed: ScrapeResult["strategyUsed"] = "direct";

    try {
      const out = await this.searchInternal(ctx, warnings);
      listings = out.listings;
      strategyUsed = out.strategyUsed;
    } catch (err) {
      warnings.push(
        `Adapter ${this.code} gagal: ${err instanceof Error ? err.message : String(err)}`
      );
    }

    return {
      marketplace: this.code,
      listings,
      fetchedAt,
      strategyUsed,
      warnings,
    };
  }

  protected abstract searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }>;

  protected safeNumber(value: unknown, fallback = 0): number {
    if (typeof value === "number" && !Number.isNaN(value)) return value;
    if (typeof value === "string") {
      const cleaned = value.replace(/[^\d.-]/g, "");
      const n = Number(cleaned);
      if (!Number.isNaN(n)) return n;
    }
    return fallback;
  }
}
