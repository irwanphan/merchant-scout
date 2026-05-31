import * as cheerio from "cheerio";
import type { StoreTier } from "../../constants";
import { BaseStoreImporter } from "./base";
import type { ImportedStore } from "./types";

/**
 * Tokopedia shop importer.
 *
 * URL pattern yang didukung:
 *  - https://www.tokopedia.com/{slug}
 *  - https://www.tokopedia.com/{slug}/etalase/{etalase_id}
 *  - https://www.tokopedia.com/{slug}/profile
 *
 * Strategi:
 *  1. Normalisasi URL ke `https://www.tokopedia.com/{slug}` (halaman utama paling stabil).
 *  2. Parse og:title untuk nama toko (strip suffix marketing/Tokopedia).
 *  3. Parse __NEXT_DATA__ untuk shop_id, badge official/gold, lokasi.
 *  4. Fallback: pakai slug sebagai externalId kalau shop_id tidak ditemukan.
 */
export class TokopediaStoreImporter extends BaseStoreImporter {
  readonly marketplace = "tokopedia" as const;

  canHandle(url: URL): boolean {
    if (!/(^|\.)tokopedia\.com$/i.test(url.hostname)) return false;
    const slug = this.extractSlug(url);
    if (!slug) return false;
    return !RESERVED_PATHS.has(slug.toLowerCase());
  }

  protected normalizeUrl(url: string): string {
    try {
      const u = new URL(url);
      const slug = this.extractSlug(u);
      if (!slug) return url;
      return `https://www.tokopedia.com/${slug}`;
    } catch {
      return url;
    }
  }

  protected extract(
    $: cheerio.CheerioAPI,
    html: string,
    warnings: string[]
  ): Partial<ImportedStore> {
    const og = this.readOpenGraph($);
    const fromNext = this.readNextData(html, warnings);

    const canonicalUrl = og.url ?? null;
    const slugFromCanonical = canonicalUrl ? this.slugFromCanonical(canonicalUrl) : null;

    const rawName = fromNext.name ?? og.title ?? null;
    const name = rawName ? this.cleanShopTitle(rawName) : null;

    return {
      name,
      description: fromNext.description ?? og.description,
      imageUrl: fromNext.imageUrl ?? og.image,
      location: fromNext.location,
      slug: fromNext.slug ?? slugFromCanonical,
      externalId: fromNext.externalId ?? fromNext.slug ?? slugFromCanonical,
      tier: fromNext.tier ?? "regular",
    };
  }

  private extractSlug(url: URL): string | null {
    const parts = url.pathname.split("/").filter(Boolean);
    return parts[0] ?? null;
  }

  private slugFromCanonical(canonical: string): string | null {
    try {
      const u = new URL(canonical);
      return this.extractSlug(u);
    } catch {
      return null;
    }
  }

  /**
   * og:title Tokopedia shop biasanya:
   *   "{Shop Name} - Cek Produk dan Penawaran Terbaik | Tokopedia"
   * Atau cuma "{Shop Name} | Tokopedia".
   */
  private cleanShopTitle(title: string): string {
    return title
      .replace(/\s*\|\s*Tokopedia\s*$/i, "")
      .replace(/\s*-\s*Cek Produk dan Penawaran Terbaik\s*$/i, "")
      .replace(/\s*-\s*Tokopedia\s*$/i, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  private readNextData(
    html: string,
    warnings: string[]
  ): {
    name: string | null;
    description: string | null;
    imageUrl: string | null;
    location: string | null;
    slug: string | null;
    externalId: string | null;
    tier: StoreTier | null;
  } {
    const empty = {
      name: null,
      description: null,
      imageUrl: null,
      location: null,
      slug: null,
      externalId: null,
      tier: null as StoreTier | null,
    };
    const match = html.match(
      /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i
    );
    if (!match) return empty;

    try {
      const parsed = JSON.parse(match[1]);
      const queries = parsed?.props?.pageProps?.dehydratedState?.queries;
      const shopCore = this.findShopCore(queries) ?? this.findShopCore(parsed);
      if (!shopCore) return empty;

      const isOfficial =
        shopCore.is_official === 1 ||
        shopCore.is_official === true ||
        shopCore.is_official_store === true;
      const isGold =
        shopCore.is_gold_merchant === true ||
        shopCore.is_power_merchant === true ||
        shopCore.is_pm_pro === true;

      const tier: StoreTier = isOfficial ? "official" : isGold ? "gold" : "regular";

      return {
        name: pickString(shopCore.name, shopCore.shop_name),
        description: pickString(shopCore.description, shopCore.tagline),
        imageUrl: pickString(shopCore.avatar, shopCore.logo, shopCore.cover),
        location: pickString(shopCore.location, shopCore.city),
        slug: pickString(shopCore.domain, shopCore.shop_domain),
        externalId: pickString(
          shopCore.shop_id ? String(shopCore.shop_id) : null,
          shopCore.id ? String(shopCore.id) : null
        ),
        tier,
      };
    } catch (err) {
      warnings.push(
        `__NEXT_DATA__ parse gagal: ${err instanceof Error ? err.message : String(err)}`
      );
      return empty;
    }
  }

  /** Cari node yang punya shape mirip "shop core" di pohon JSON. */
  private findShopCore(node: unknown): Record<string, unknown> | null {
    if (!node || typeof node !== "object") return null;
    const obj = node as Record<string, unknown>;

    if (this.looksLikeShopCore(obj)) return obj;

    for (const value of Object.values(obj)) {
      if (value && typeof value === "object") {
        const found = this.findShopCore(value);
        if (found) return found;
      }
    }
    return null;
  }

  private looksLikeShopCore(obj: Record<string, unknown>): boolean {
    const hasShopId = typeof obj.shop_id !== "undefined" || typeof obj.shopID !== "undefined";
    const hasName = typeof obj.shop_name === "string" || typeof obj.name === "string";
    const hasDomain =
      typeof obj.domain === "string" || typeof obj.shop_domain === "string";
    return (hasShopId && hasName) || (hasDomain && hasName);
  }
}

const RESERVED_PATHS = new Set([
  "search",
  "p",
  "discovery",
  "help",
  "register",
  "login",
  "promo",
  "find",
  "feed",
  "cart",
  "checkout",
  "favorit",
  "akun",
  "kategori",
]);

function pickString(...values: unknown[]): string | null {
  for (const v of values) {
    if (typeof v === "string" && v.trim() !== "") return v.trim();
  }
  return null;
}
