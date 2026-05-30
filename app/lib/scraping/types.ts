import type { MarketplaceCode } from "../constants";

export interface ScrapeContext {
  keyword: string;
  storeExternalId?: string | null;
  storeSlug?: string | null;
  maxResults?: number;
  signal?: AbortSignal;
}

export interface RawListing {
  externalId: string;
  title: string;
  url: string;
  imageUrl?: string | null;
  price: number;
  originalPrice?: number | null;
  currency?: string;
  soldCount?: number;
  rating?: number | null;
  reviewCount?: number;
  stock?: number | null;
  storeExternalId?: string | null;
  storeName?: string | null;
  location?: string | null;
  raw?: Record<string, unknown>;
}

export interface ScrapeResult {
  marketplace: MarketplaceCode;
  listings: RawListing[];
  fetchedAt: Date;
  strategyUsed: "direct" | "zenrows" | "playwright";
  warnings: string[];
}

/**
 * Kontrak setiap marketplace adapter.
 * Setiap implementasi WAJIB:
 *  - Idempotent: pemanggilan ulang harus aman
 *  - Tidak melempar untuk error parsing parsial; collect warnings sebagai gantinya
 *  - Hormati ctx.signal untuk cancellation
 */
export interface MarketplaceAdapter {
  readonly code: MarketplaceCode;
  search(ctx: ScrapeContext): Promise<ScrapeResult>;
}
