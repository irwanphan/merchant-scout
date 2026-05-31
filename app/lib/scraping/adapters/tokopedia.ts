import * as cheerio from "cheerio";
import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter Tokopedia — search listing.
 *
 * Strategi berlapis (defensive — Tokopedia sering ubah struktur):
 *  1. **GraphQL search** (`gql.tokopedia.com/graphql/SearchProductV5Query`)
 *     → endpoint resmi yang dipakai web mereka. Tidak butuh auth untuk
 *       query search publik, tapi butuh header `X-TKPD-USERID: 0`.
 *  2. **SSR HTML + __NEXT_DATA__** sebagai fallback. Halaman search di-render
 *     server-side; data hidrasi React Query ada di `__NEXT_DATA__`.
 *  3. **Cheerio HTML cards** sebagai last resort kalau __NEXT_DATA__ shape
 *     berubah lagi.
 *
 * Catatan: kalau target.storeSlug tersedia → narrow search ke etalase toko.
 */
export class TokopediaAdapter extends BaseMarketplaceAdapter {
  readonly code = "tokopedia" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const maxResults = ctx.maxResults ?? 60;

    const viaApi = await this.viaGraphQL(ctx, maxResults, warnings);
    if (viaApi.listings.length > 0) return viaApi;

    const viaSsr = await this.viaSsrHtml(ctx, maxResults, warnings);
    if (viaSsr.listings.length > 0) return viaSsr;

    return viaApi.listings.length >= viaSsr.listings.length ? viaApi : viaSsr;
  }

  private async viaGraphQL(
    ctx: ScrapeContext,
    maxResults: number,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const params = new URLSearchParams({
      device: "desktop",
      source: ctx.storeSlug ? "shop" : "universe",
      st: "product",
      ob: "23",
      page: "1",
      rows: String(maxResults),
      q: ctx.keyword,
    });
    if (ctx.storeSlug) params.set("shop_domain", ctx.storeSlug);

    const body = JSON.stringify([
      {
        operationName: "SearchProductV5Query",
        variables: { params: params.toString() },
        query: GQL_SEARCH_QUERY,
      },
    ]);

    try {
      const res = await this.http.fetch({
        url: "https://gql.tokopedia.com/graphql/SearchProductV5Query",
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "*/*",
          Origin: "https://www.tokopedia.com",
          Referer: "https://www.tokopedia.com/search",
          "X-TKPD-USERID": "0",
          "X-Source": "tokopedia-lite",
          "X-Device": "desktop",
        },
        body,
        proxyCountry: "id",
      });

      if (res.status !== 200) {
        warnings.push(`Tokopedia GraphQL ${res.status}`);
        return { listings: [], strategyUsed: res.source };
      }

      const json = JSON.parse(res.body);
      const products = this.diveSearchProducts(json);
      if (products.length === 0) {
        warnings.push("Tokopedia GraphQL response kosong / shape baru");
        return { listings: [], strategyUsed: res.source };
      }

      const listings = products
        .map((p) => this.mapGqlProduct(p))
        .filter((l): l is RawListing => l !== null)
        .slice(0, maxResults);

      return { listings, strategyUsed: res.source };
    } catch (err) {
      warnings.push(
        `Tokopedia GraphQL error: ${err instanceof Error ? err.message : String(err)}`
      );
      return { listings: [], strategyUsed: "direct" };
    }
  }

  private async viaSsrHtml(
    ctx: ScrapeContext,
    maxResults: number,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    const params = new URLSearchParams({ q: ctx.keyword, source: "universe", st: "product" });
    const url = ctx.storeSlug
      ? `https://www.tokopedia.com/${ctx.storeSlug}/etalase/all?${params.toString()}`
      : `https://www.tokopedia.com/search?${params.toString()}`;

    try {
      const res = await this.http.fetch({ url, requireJs: true, proxyCountry: "id" });
      if (res.status !== 200) {
        warnings.push(`Tokopedia SSR ${res.status}`);
        return { listings: [], strategyUsed: res.source };
      }

      const fromNext = this.parseNextDataSearchResults(res.body, warnings);
      const fromHtml = fromNext.length === 0 ? this.parseHtmlCards(res.body, warnings) : [];
      const all = fromNext.length > 0 ? fromNext : fromHtml;
      return { listings: all.slice(0, maxResults), strategyUsed: res.source };
    } catch (err) {
      warnings.push(
        `Tokopedia SSR error: ${err instanceof Error ? err.message : String(err)}`
      );
      return { listings: [], strategyUsed: "direct" };
    }
  }

  /** Cari node products di tree GraphQL/JSON apapun. */
  private diveSearchProducts(root: unknown): SearchProduct[] {
    const out: SearchProduct[] = [];
    const visit = (node: unknown) => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) {
        node.forEach(visit);
        return;
      }
      const obj = node as Record<string, unknown>;
      if (Array.isArray(obj.products) && obj.products.length > 0) {
        for (const p of obj.products) {
          if (p && typeof p === "object" && (("id" in p) || ("name" in p))) {
            out.push(p as SearchProduct);
          }
        }
      }
      for (const v of Object.values(obj)) visit(v);
    };
    visit(root);
    return out;
  }

  private mapGqlProduct(p: SearchProduct): RawListing | null {
    const id = String(p.id ?? p.productID ?? "");
    const name = (p.name ?? p.title ?? "").toString().trim();
    if (!id || !name) return null;

    const priceObj = typeof p.price === "object" && p.price !== null ? p.price : null;
    const priceFlat = typeof p.price === "object" ? undefined : p.price;
    const price =
      this.safeNumber(priceObj?.number) ||
      this.safeNumber(p.priceInt) ||
      this.safeNumber(priceFlat);
    if (!price) return null;

    const originalPrice =
      this.safeNumber(p.original_price) ||
      this.safeNumber(p.originalPrice) ||
      this.safeNumber(priceObj?.original) ||
      null;

    const stock = p.stock != null ? this.safeNumber(p.stock) : null;
    const sold =
      this.safeNumber(p.countSold) ||
      this.safeNumber(p.count_sold) ||
      this.safeNumber(p.label_groups?.[0]?.title) ||
      0;

    const rating =
      this.safeNumber(p.rating) ||
      this.safeNumber(p.ratingAverage) ||
      this.safeNumber(p.rating_average) ||
      null;

    const shop = (p.shop ?? {}) as Record<string, unknown>;
    const imageUrl = this.pickImageUrl(p);
    return {
      externalId: id,
      title: name,
      url: String(p.url ?? p.productURL ?? `https://www.tokopedia.com/product/${id}`),
      imageUrl,
      price,
      originalPrice: originalPrice && originalPrice > 0 ? originalPrice : null,
      currency: "IDR",
      soldCount: sold,
      rating,
      reviewCount:
        this.safeNumber(p.reviewCount ?? p.review_count ?? p.countReview) || 0,
      stock,
      storeExternalId: shop.id != null ? String(shop.id) : null,
      storeName: typeof shop.name === "string" ? shop.name : null,
      location:
        (typeof p.location === "string" ? p.location : undefined) ??
        (typeof shop.city === "string" ? (shop.city as string) : null),
      raw: p as unknown as Record<string, unknown>,
    };
  }

  private pickImageUrl(p: SearchProduct): string | null {
    if (typeof p.imageUrl === "string") return p.imageUrl;
    if (typeof p.image_url === "string") return p.image_url;
    if (typeof p.mediaURL === "string") return p.mediaURL;
    if (p.mediaURL && typeof p.mediaURL === "object") {
      const m = p.mediaURL as { image?: string; image300?: string };
      return m.image ?? m.image300 ?? null;
    }
    return null;
  }

  /**
   * Parse __NEXT_DATA__ → cari array yang isinya objek mirip product card.
   * Tokopedia ubah shape sering, jadi pakai BFS yang fleksibel.
   */
  private parseNextDataSearchResults(html: string, warnings: string[]): RawListing[] {
    const match = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i);
    if (!match) {
      warnings.push("Tokopedia: __NEXT_DATA__ tidak ditemukan");
      return [];
    }
    try {
      const parsed = JSON.parse(match[1]);
      const products = this.diveSearchProducts(parsed);
      if (products.length === 0) {
        warnings.push("Tokopedia: __NEXT_DATA__ tidak punya products[]");
        return [];
      }
      return products
        .map((p) => this.mapGqlProduct(p))
        .filter((l): l is RawListing => l !== null);
    } catch (err) {
      warnings.push(
        `Tokopedia __NEXT_DATA__ parse error: ${err instanceof Error ? err.message : String(err)}`
      );
      return [];
    }
  }

  /**
   * Last resort: parse product cards visible di HTML pakai data-testid.
   * Selector ini paling rapuh, tapi cukup untuk fallback awal.
   */
  private parseHtmlCards(html: string, warnings: string[]): RawListing[] {
    const $ = cheerio.load(html);
    const out: RawListing[] = [];

    // Selector card lama: [data-testid="divProductWrapper"]; baru: a[data-testid="lnkProductContainer"]
    const candidates = $('a[data-testid="lnkProductContainer"], div[data-testid="divProductWrapper"] a');
    candidates.each((_, el) => {
      const $el = $(el);
      const href = $el.attr("href") ?? "";
      if (!href) return;

      const title = $el.find('span[data-testid="spnSRPProdName"]').text().trim() ||
        $el.find("h3, span.line-clamp-2, span.css-3um8ox").first().text().trim();
      const priceText =
        $el.find('div[data-testid="spnSRPProdPrice"]').text().trim() ||
        $el.find('div.prd_link-product-price, span.css-1ksb19c').first().text().trim();
      const price = this.parseIdr(priceText);
      if (!title || !price) return;

      const externalId = this.idFromUrl(href);
      if (!externalId) return;

      const imageUrl = $el.find("img").attr("src") ?? null;
      const shopName = $el.find('span[data-testid="spnSRPProdTabShopName"]').text().trim() || null;
      const location = $el.find('span[data-testid="spnSRPProdTabShopLoc"]').text().trim() || null;

      out.push({
        externalId,
        title,
        url: href.startsWith("http") ? href : `https://www.tokopedia.com${href}`,
        imageUrl,
        price,
        currency: "IDR",
        soldCount: 0,
        stock: null,
        storeExternalId: null,
        storeName: shopName,
        location,
      });
    });

    if (out.length === 0) {
      warnings.push("Tokopedia: HTML cards juga 0 — selector mungkin sudah berubah");
    }
    return out;
  }

  private parseIdr(text: string): number | null {
    if (!text) return null;
    const digits = text.replace(/[^\d]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  private idFromUrl(url: string): string | null {
    // Tokopedia product URL: /<shop>/<slug>?... → kita pakai shop+slug sebagai stable id
    try {
      const u = new URL(url, "https://www.tokopedia.com");
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) return `${parts[0]}/${parts[1]}`;
      return parts.join("/") || null;
    } catch {
      return null;
    }
  }
}

interface SearchProduct {
  id?: string | number;
  productID?: string | number;
  name?: string;
  title?: string;
  url?: string;
  productURL?: string;
  imageUrl?: string;
  image_url?: string;
  mediaURL?: string | { image?: string; image300?: string };
  price?: number | string | { number?: number; original?: number };
  priceInt?: number;
  original_price?: number;
  originalPrice?: number;
  countSold?: number;
  count_sold?: number;
  countReview?: number;
  rating?: number;
  ratingAverage?: number;
  rating_average?: number;
  reviewCount?: number;
  review_count?: number;
  stock?: number;
  location?: string;
  shop?: { id?: string | number; name?: string; city?: string };
  label_groups?: Array<{ title?: string }>;
}

const GQL_SEARCH_QUERY = `
query SearchProductV5Query($params: String!) {
  searchProductV5(params: $params) {
    header { totalData responseCode keywordProcess componentID }
    data {
      totalDataText
      banner { position imageURL applink url }
      isQuerySafe
      ticker { id text query typeId componentId trackingOption }
      redirection { redirectURL }
      related { relatedKeyword position trackingOption otherRelated { keyword url applink productList { id name applink url imageURL price priceStr } } }
      suggestion { currentKeyword suggestion text query }
      products {
        id name url applink mediaURL { image image300 }
        shop { id name url city tier }
        badge { id title url }
        price { text number original }
        freeOngkir { isActive imageURL }
        labelGroups { position title type url styles { key value } }
        rating ratingAverage countReview countSold
        category categoryID categoryBreadcrumb
        warehouseIdDefault minOrder stock
        meta { isImageBlurred warehouseID componentID parentProductID isPortrait }
      }
    }
  }
}`;
