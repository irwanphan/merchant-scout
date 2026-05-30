import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter Shopee.
 *
 * Catatan implementasi:
 * - Shopee anti-bot ketat (signature header). Hampir selalu butuh ZenRows
 *   premium proxy + js_render.
 * - Untuk MVP, hit endpoint internal `/api/v4/search/search_items?keyword=...`
 *   sebagai entry point. Kalau gagal -> ZenRows.
 * - Filter store: parameter `match_id` (shopid) bisa dipakai untuk store-specific.
 */
export class ShopeeAdapter extends BaseMarketplaceAdapter {
  readonly code = "shopee" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const apiParams = new URLSearchParams({
      by: "relevancy",
      keyword: ctx.keyword,
      limit: String(ctx.maxResults ?? 30),
      newest: "0",
      order: "desc",
      page_type: "search",
      scenario: "PAGE_GLOBAL_SEARCH",
      version: "2",
    });
    if (ctx.storeExternalId) apiParams.set("match_id", ctx.storeExternalId);

    const url = `https://shopee.co.id/api/v4/search/search_items?${apiParams.toString()}`;
    const res = await this.http.fetch({
      url,
      requireJs: false,
      premiumProxy: true,
      proxyCountry: "id",
      headers: {
        Referer: "https://shopee.co.id/",
        "X-API-SOURCE": "pc",
      },
    });

    if (res.status !== 200) {
      warnings.push(`Shopee status ${res.status}`);
      return { listings: [], strategyUsed: res.source === "zenrows" ? "zenrows" : "direct" };
    }

    warnings.push("Shopee parser belum diimplementasikan penuh — placeholder");
    return {
      listings: [],
      strategyUsed: res.source === "zenrows" ? "zenrows" : "direct",
    };
  }
}
