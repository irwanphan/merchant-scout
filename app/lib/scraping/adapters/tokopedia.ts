import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter Tokopedia.
 *
 * Catatan implementasi:
 * - Tokopedia memakai GraphQL internal di /graphql.
 * - Untuk MVP, kita query SSR HTML pencarian publik dan parse data
 *   dari __NEXT_DATA__ atau script JSON-LD ketika tersedia.
 * - Bila gagal -> fallback ZenRows JS rendering.
 *
 * TODO (production):
 *  - Implement parser proper untuk struktur __NEXT_DATA__
 *  - Tambah dukungan store-only search (URL pattern: /{shop_slug}/search?q=...)
 */
export class TokopediaAdapter extends BaseMarketplaceAdapter {
  readonly code = "tokopedia" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const params = new URLSearchParams({ q: ctx.keyword, source: "universe", st: "product" });
    let url: string;
    if (ctx.storeSlug) {
      url = `https://www.tokopedia.com/${ctx.storeSlug}/etalase/all?${params.toString()}`;
    } else {
      url = `https://www.tokopedia.com/search?${params.toString()}`;
    }

    const res = await this.http.fetch({ url, requireJs: true, proxyCountry: "id" });
    if (res.status !== 200) {
      warnings.push(`Tokopedia status ${res.status}`);
      return { listings: [], strategyUsed: res.source === "zenrows" ? "zenrows" : "direct" };
    }

    warnings.push("Tokopedia parser belum diimplementasikan penuh — placeholder");
    return {
      listings: [],
      strategyUsed: res.source === "zenrows" ? "zenrows" : "direct",
    };
  }
}
