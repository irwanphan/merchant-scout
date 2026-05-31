import * as cheerio from "cheerio";
import type { MarketplaceCode } from "../../constants";
import type { HttpClient } from "../http-client";
import type { ImportedStore, StoreImporter } from "./types";

/**
 * Template Method base untuk store importer.
 *
 * SOLID:
 * - SRP: orchestration HTTP + parsing umum (og: meta, JSON-LD organization).
 * - OCP: subclass override `extract()` untuk parsing custom marketplace.
 */
export abstract class BaseStoreImporter implements StoreImporter {
  abstract readonly marketplace: MarketplaceCode;

  constructor(protected readonly http: HttpClient) {}

  abstract canHandle(url: URL): boolean;

  /** Override jika marketplace butuh URL khusus untuk fetch (mis. normalisasi). */
  protected normalizeUrl(url: string): string {
    return url;
  }

  protected requireJsRender(): boolean {
    return false;
  }

  async fetch(url: string): Promise<ImportedStore> {
    const warnings: string[] = [];
    const targetUrl = this.normalizeUrl(url);

    const res = await this.http.fetch({
      url: targetUrl,
      requireJs: this.requireJsRender(),
      proxyCountry: "id",
    });

    if (res.status !== 200) {
      warnings.push(`HTTP ${res.status} dari ${this.marketplace}`);
      return this.empty(targetUrl, res.source, warnings);
    }

    try {
      const $ = cheerio.load(res.body);
      const data = this.extract($, res.body, warnings);
      return {
        marketplace: this.marketplace,
        sourceUrl: targetUrl,
        strategyUsed: res.source,
        warnings,
        tier: "regular",
        ...data,
      };
    } catch (err) {
      warnings.push(
        `Parser ${this.marketplace} error: ${err instanceof Error ? err.message : String(err)}`
      );
      return this.empty(targetUrl, res.source, warnings);
    }
  }

  /** Default extractor: og: meta. Subclass biasanya akan override total. */
  protected extract(
    $: cheerio.CheerioAPI,
    _html: string,
    _warnings: string[]
  ): Partial<ImportedStore> {
    const og = this.readOpenGraph($);
    return {
      name: og.title,
      description: og.description,
      imageUrl: og.image,
    };
  }

  protected readOpenGraph($: cheerio.CheerioAPI) {
    const meta = (key: string, attr: "property" | "name" = "property") =>
      $(`meta[${attr}="${key}"]`).attr("content") ?? null;
    return {
      title: meta("og:title"),
      image: meta("og:image"),
      description: meta("og:description"),
      url: meta("og:url"),
    };
  }

  private empty(
    url: string,
    source: "direct" | "zenrows",
    warnings: string[]
  ): ImportedStore {
    return {
      marketplace: this.marketplace,
      sourceUrl: url,
      strategyUsed: source,
      warnings,
      tier: "regular",
    };
  }
}
