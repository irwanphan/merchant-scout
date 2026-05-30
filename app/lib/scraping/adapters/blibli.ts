import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter Blibli.
 *
 * Blibli relatif paling mudah. Pencarian publik mengembalikan data SSR
 * yang bisa diparse dari HTML. Direct fetch biasanya cukup.
 */
export class BlibliAdapter extends BaseMarketplaceAdapter {
  readonly code = "blibli" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const params = new URLSearchParams({ searchTerm: ctx.keyword });
    if (ctx.storeExternalId) params.set("merchantCode", ctx.storeExternalId);
    const url = `https://www.blibli.com/backend/search/products?${params.toString()}`;

    const res = await this.http.fetch({ url, proxyCountry: "id" });
    if (res.status !== 200) {
      warnings.push(`Blibli status ${res.status}`);
      return { listings: [], strategyUsed: res.source === "zenrows" ? "zenrows" : "direct" };
    }

    warnings.push("Blibli parser belum diimplementasikan penuh — placeholder");
    return {
      listings: [],
      strategyUsed: res.source === "zenrows" ? "zenrows" : "direct",
    };
  }
}
