import * as cheerio from "cheerio";
import type { MarketplaceCode } from "../../constants";
import type { HttpClient } from "../http-client";
import type { ImportedProduct, ProductImporter } from "./types";

/**
 * Template Method base untuk semua importer PDP.
 *
 * SOLID:
 * - SRP: hanya orchestration fetch + parse. Marketplace specifics di subclass.
 * - OCP: subclass cukup override `extract()` untuk strategi parsing custom.
 *   Default `extract()` sudah handle JSON-LD Product + OpenGraph yang
 *   cukup untuk Tokopedia/Blibli/Lazada.
 */
export abstract class BaseProductImporter implements ProductImporter {
  abstract readonly marketplace: MarketplaceCode;

  constructor(protected readonly http: HttpClient) {}

  abstract canHandle(url: URL): boolean;

  async fetch(url: string): Promise<ImportedProduct> {
    const warnings: string[] = [];
    const res = await this.http.fetch({
      url,
      requireJs: this.requireJsRender(),
      proxyCountry: "id",
    });

    if (res.status !== 200) {
      warnings.push(`HTTP ${res.status} dari ${this.marketplace}`);
      return this.empty(url, res.source, warnings);
    }

    try {
      const $ = cheerio.load(res.body);
      const data = this.extract($, res.body, warnings);
      return {
        marketplace: this.marketplace,
        sourceUrl: url,
        strategyUsed: res.source,
        warnings,
        ...data,
      };
    } catch (err) {
      warnings.push(
        `Parser ${this.marketplace} error: ${err instanceof Error ? err.message : String(err)}`
      );
      return this.empty(url, res.source, warnings);
    }
  }

  /** Override kalau marketplace butuh JS rendering (default: false). */
  protected requireJsRender(): boolean {
    return false;
  }

  /**
   * Default extractor: JSON-LD Product → OpenGraph meta fallback.
   * Subclass boleh override total untuk strategi custom (mis. __NEXT_DATA__).
   */
  protected extract(
    $: cheerio.CheerioAPI,
    _html: string,
    warnings: string[]
  ): Partial<ImportedProduct> {
    const ld = this.findJsonLdProduct($);
    const og = this.readOpenGraph($);

    if (!ld && !og.title) {
      warnings.push("Tidak menemukan JSON-LD Product atau meta OpenGraph");
    }

    const offers = ld?.offers
      ? Array.isArray(ld.offers)
        ? ld.offers[0]
        : ld.offers
      : null;

    const priceRaw = offers?.price ?? og.price;
    const price = this.parsePrice(priceRaw);

    return {
      name: this.firstNonEmpty(ld?.name, og.title),
      brandName: this.firstNonEmpty(
        typeof ld?.brand === "string" ? ld?.brand : ld?.brand?.name,
        og.brand
      ),
      categoryHint: this.firstNonEmpty(ld?.category, og.category),
      description: this.firstNonEmpty(ld?.description, og.description),
      imageUrl: this.firstNonEmpty(
        Array.isArray(ld?.image) ? ld?.image[0] : ld?.image,
        og.image
      ),
      sku: this.firstNonEmpty(ld?.sku, ld?.mpn, og.retailerItemId),
      price,
      currency: this.firstNonEmpty(offers?.priceCurrency, og.currency, "IDR"),
    };
  }

  protected findJsonLdProduct($: cheerio.CheerioAPI): JsonLdProduct | null {
    const scripts = $('script[type="application/ld+json"]').toArray();
    for (const el of scripts) {
      const text = $(el).contents().text().trim();
      if (!text) continue;
      try {
        const data = JSON.parse(text);
        const items: unknown[] = Array.isArray(data)
          ? data
          : data["@graph"]
            ? (data["@graph"] as unknown[])
            : [data];
        for (const item of items) {
          if (this.isProduct(item)) return item as JsonLdProduct;
        }
      } catch {
        // skip JSON-LD yang malformed
      }
    }
    return null;
  }

  protected readOpenGraph($: cheerio.CheerioAPI) {
    const meta = (key: string, attr: "property" | "name" = "property") =>
      $(`meta[${attr}="${key}"]`).attr("content") ?? null;
    return {
      title: meta("og:title"),
      image: meta("og:image"),
      description: meta("og:description"),
      price: meta("product:price:amount") ?? meta("og:price:amount"),
      currency: meta("product:price:currency") ?? meta("og:price:currency"),
      brand: meta("product:brand") ?? meta("og:brand"),
      category: meta("product:category"),
      retailerItemId: meta("product:retailer_item_id"),
    };
  }

  protected parsePrice(value: unknown): number | null {
    if (value == null) return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value === "string") {
      const cleaned = value.replace(/[^\d.,]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "");
      const normalized = cleaned.replace(/,(\d{1,2})$/, ".$1").replace(/,/g, "");
      const n = Number(normalized);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    return null;
  }

  protected firstNonEmpty<T>(...values: (T | null | undefined)[]): T | null {
    for (const v of values) {
      if (v == null) continue;
      if (typeof v === "string" && v.trim() === "") continue;
      return v;
    }
    return null;
  }

  private isProduct(item: unknown): item is JsonLdProduct {
    if (!item || typeof item !== "object") return false;
    const type = (item as Record<string, unknown>)["@type"];
    if (typeof type === "string") return type.toLowerCase() === "product";
    if (Array.isArray(type)) return type.some((t) => String(t).toLowerCase() === "product");
    return false;
  }

  private empty(
    url: string,
    source: "direct" | "zenrows",
    warnings: string[]
  ): ImportedProduct {
    return {
      marketplace: this.marketplace,
      sourceUrl: url,
      strategyUsed: source,
      warnings,
    };
  }
}

export interface JsonLdProduct {
  "@type"?: string | string[];
  name?: string;
  description?: string;
  sku?: string;
  mpn?: string;
  image?: string | string[];
  category?: string;
  brand?: string | { name?: string };
  offers?: JsonLdOffer | JsonLdOffer[];
}

export interface JsonLdOffer {
  price?: string | number;
  priceCurrency?: string;
  availability?: string;
  seller?: { name?: string };
}
