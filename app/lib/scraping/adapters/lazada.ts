import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter Lazada Indonesia.
 *
 * Mirip Shopee dari segi proteksi. Endpoint search publik:
 * https://www.lazada.co.id/catalog/?q=keyword
 * Untuk store-specific: https://www.lazada.co.id/shop/{store_slug}/?q=keyword
 */
export class LazadaAdapter extends BaseMarketplaceAdapter {
  readonly code = "lazada" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const params = new URLSearchParams({ q: ctx.keyword, ajax: "true" });
    let url: string;
    if (ctx.storeSlug) {
      url = `https://www.lazada.co.id/shop/${ctx.storeSlug}/?${params.toString()}`;
    } else {
      url = `https://www.lazada.co.id/catalog/?${params.toString()}`;
    }

    const res = await this.http.fetch({
      url,
      requireJs: true,
      premiumProxy: true,
      proxyCountry: "id",
    });

    if (res.status !== 200) {
      warnings.push(`Lazada status ${res.status}`);
      return { listings: [], strategyUsed: res.source === "zenrows" ? "zenrows" : "direct" };
    }

    warnings.push("Lazada parser belum diimplementasikan penuh — placeholder");
    return {
      listings: [],
      strategyUsed: res.source === "zenrows" ? "zenrows" : "direct",
    };
  }
}
