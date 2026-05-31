import * as cheerio from "cheerio";
import { BaseProductImporter } from "./base";
import type { ImportedProduct } from "./types";

/**
 * Tokopedia PDP importer.
 *
 * Strategi:
 *  1. Coba JSON-LD <script type="application/ld+json"> @type=Product (default base).
 *  2. Kalau gagal / kosong → cari __NEXT_DATA__ dan dig pdpGetLayout.
 *  3. Ekstrak store slug dari URL pattern: /<shop_slug>/<product_slug>.
 */
export class TokopediaProductImporter extends BaseProductImporter {
  readonly marketplace = "tokopedia" as const;

  canHandle(url: URL): boolean {
    return /(^|\.)tokopedia\.com$/i.test(url.hostname);
  }

  protected requireJsRender(): boolean {
    return false;
  }

  protected extract(
    $: cheerio.CheerioAPI,
    html: string,
    warnings: string[]
  ): Partial<ImportedProduct> {
    const base = super.extract($, html, warnings);
    const fromNext = this.readNextData(html, warnings);
    const storeFromUrl = this.parseStoreFromSourceUrl($);

    const storeName = fromNext.storeName ?? null;
    const rawName = base.name ?? fromNext.name ?? null;
    const cleanName = rawName ? this.cleanTokopediaTitle(rawName, storeName) : null;

    return {
      ...base,
      name: cleanName,
      brandName: base.brandName ?? fromNext.brandName,
      categoryHint: base.categoryHint ?? fromNext.categoryHint,
      description: base.description ?? fromNext.description,
      imageUrl: base.imageUrl ?? fromNext.imageUrl,
      price: base.price ?? fromNext.price,
      sku: base.sku ?? fromNext.sku,
      externalId: fromNext.externalId ?? storeFromUrl.productSlug ?? null,
      storeName,
      storeSlug: fromNext.storeSlug ?? storeFromUrl.storeSlug ?? null,
    };
  }

  /**
   * Bersihkan og:title Tokopedia: `{name} di {shop} | Tokopedia`.
   * - Strip " | Tokopedia" di akhir.
   * - Strip " di {shopName}" kalau nama toko diketahui (lebih aman).
   * - Fallback heuristik: kalau shop tidak diketahui, strip pola " di {<=60 chars}".
   */
  private cleanTokopediaTitle(title: string, shopName: string | null): string {
    let cleaned = title.replace(/\s*\|\s*Tokopedia\s*$/i, "").trim();
    if (shopName) {
      const escaped = shopName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      cleaned = cleaned.replace(new RegExp(`\\s+di\\s+${escaped}\\s*$`, "i"), "");
    } else {
      const match = cleaned.match(/^(.+?)\s+di\s+[^|]{1,60}$/i);
      if (match) cleaned = match[1];
    }
    return cleaned.replace(/\s+/g, " ").trim();
  }

  private readNextData(html: string, warnings: string[]): Partial<ImportedProduct> {
    const match = html.match(
      /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
    );
    if (!match) return {};
    try {
      const parsed = JSON.parse(match[1]);
      const queries = parsed?.props?.pageProps?.dehydratedState?.queries;
      const node = this.findPdpNode(queries) ?? parsed?.props?.pageProps;
      if (!node) return {};
      return this.flattenPdp(node);
    } catch (err) {
      warnings.push(
        `__NEXT_DATA__ parse gagal: ${err instanceof Error ? err.message : String(err)}`
      );
      return {};
    }
  }

  private findPdpNode(queries: unknown): Record<string, unknown> | null {
    if (!Array.isArray(queries)) return null;
    for (const q of queries) {
      const data = (q as Record<string, unknown>)?.state as Record<string, unknown> | undefined;
      const inner = data?.data as Record<string, unknown> | undefined;
      if (!inner) continue;
      if (inner.pdpGetLayout || inner.pdpGetData || inner.productInfo) return inner;
    }
    return null;
  }

  private flattenPdp(node: Record<string, unknown>): Partial<ImportedProduct> {
    const layout = (node.pdpGetLayout ?? node.pdpGetData ?? node) as Record<string, unknown>;
    const basicInfo = layout?.basicInfo as Record<string, unknown> | undefined;
    const shop = (basicInfo?.shop ?? layout?.shop) as Record<string, unknown> | undefined;
    const category = basicInfo?.category as Record<string, unknown> | undefined;
    const components = layout?.components as Array<Record<string, unknown>> | undefined;
    const productContent = this.findComponent(components, "product_content");
    const pdpImages = this.findComponent(components, "product_media");
    const data = (productContent?.data as Array<Record<string, unknown>>)?.[0];
    const mediaData = (pdpImages?.data as Array<Record<string, unknown>>)?.[0];
    const firstImage = (mediaData?.media as Array<Record<string, unknown>>)?.[0]?.URLOriginal as
      | string
      | undefined;

    const price = this.parsePrice(
      (data?.price as Record<string, unknown>)?.value ?? data?.priceFmt
    );

    return {
      name: (data?.name as string) ?? (basicInfo?.alias as string) ?? null,
      brandName: (basicInfo?.brand as string) ?? null,
      categoryHint: (category?.name as string) ?? null,
      imageUrl: firstImage ?? null,
      price,
      externalId: (basicInfo?.id as string) ?? null,
      sku: (basicInfo?.sku as string) ?? null,
      storeName: (shop?.name as string) ?? null,
      storeSlug: (shop?.domain as string) ?? null,
    };
  }

  private findComponent(
    components: Array<Record<string, unknown>> | undefined,
    name: string
  ): Record<string, unknown> | undefined {
    if (!Array.isArray(components)) return undefined;
    return components.find((c) => c?.name === name);
  }

  private parseStoreFromSourceUrl($: cheerio.CheerioAPI): {
    storeSlug: string | null;
    productSlug: string | null;
  } {
    const canonical =
      $('link[rel="canonical"]').attr("href") ??
      $('meta[property="og:url"]').attr("content") ??
      null;
    if (!canonical) return { storeSlug: null, productSlug: null };
    try {
      const u = new URL(canonical);
      const parts = u.pathname.split("/").filter(Boolean);
      if (parts.length >= 2) {
        return { storeSlug: parts[0] ?? null, productSlug: parts[1] ?? null };
      }
    } catch {
      // ignore
    }
    return { storeSlug: null, productSlug: null };
  }
}
