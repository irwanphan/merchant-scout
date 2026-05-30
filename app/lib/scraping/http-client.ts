import { getEnv } from "../env.server";

export interface FetchOptions {
  url: string;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Hint apakah halaman butuh JS rendering. */
  requireJs?: boolean;
  /** Premium proxy (residential). Lebih mahal di ZenRows. */
  premiumProxy?: boolean;
  /** Country code ZenRows (id = Indonesia). */
  proxyCountry?: string;
  signal?: AbortSignal;
}

export interface FetchResult {
  status: number;
  body: string;
  source: "direct" | "zenrows";
  url: string;
}

/**
 * HttpClient adalah abstraksi tunggal untuk semua HTTP request scraping.
 * Mengimplementasikan strategi tiered (direct -> ZenRows fallback).
 *
 * SOLID:
 * - SRP: HANYA urusan pengambilan halaman (no parsing).
 * - OCP: strategi baru (e.g. Playwright) bisa ditambah tanpa ubah caller.
 */
export class HttpClient {
  constructor(
    private readonly options: {
      strategy: "tiered" | "direct" | "zenrows";
      zenrowsApiKey: string;
      zenrowsBaseUrl: string;
      userAgent: string;
      requestDelayMs: number;
    }
  ) {}

  static fromEnv(): HttpClient {
    const env = getEnv();
    return new HttpClient({
      strategy: env.SCRAPER_STRATEGY,
      zenrowsApiKey: env.ZENROWS_API_KEY,
      zenrowsBaseUrl: env.ZENROWS_BASE_URL,
      userAgent: env.SCRAPER_USER_AGENT,
      requestDelayMs: env.SCRAPER_REQUEST_DELAY_MS,
    });
  }

  async fetch(opts: FetchOptions): Promise<FetchResult> {
    if (this.options.requestDelayMs > 0) {
      await new Promise((r) => setTimeout(r, this.options.requestDelayMs));
    }

    const strategy = this.options.strategy;

    if (strategy === "direct") {
      return await this.fetchDirect(opts);
    }
    if (strategy === "zenrows") {
      return await this.fetchZenrows(opts);
    }

    try {
      const direct = await this.fetchDirect(opts);
      const isBlocked = direct.status === 403 || direct.status === 429 || direct.status >= 500;
      if (!isBlocked) return direct;
    } catch {
      // ignore -> fallback ke ZenRows
    }
    return await this.fetchZenrows(opts);
  }

  private async fetchDirect(opts: FetchOptions): Promise<FetchResult> {
    const res = await fetch(opts.url, {
      method: opts.method ?? "GET",
      headers: {
        "User-Agent": this.options.userAgent,
        "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.9,*/*;q=0.8",
        ...(opts.headers ?? {}),
      },
      body: opts.body,
      signal: opts.signal,
    });
    const body = await res.text();
    return { status: res.status, body, source: "direct", url: opts.url };
  }

  private async fetchZenrows(opts: FetchOptions): Promise<FetchResult> {
    if (!this.options.zenrowsApiKey) {
      throw new Error("ZENROWS_API_KEY belum di-set, tidak bisa fallback ke ZenRows");
    }
    const params = new URLSearchParams({
      apikey: this.options.zenrowsApiKey,
      url: opts.url,
    });
    if (opts.requireJs) params.set("js_render", "true");
    if (opts.premiumProxy) params.set("premium_proxy", "true");
    if (opts.proxyCountry) params.set("proxy_country", opts.proxyCountry);

    const zenUrl = `${this.options.zenrowsBaseUrl}?${params.toString()}`;
    const res = await fetch(zenUrl, {
      method: opts.method ?? "GET",
      headers: opts.headers,
      body: opts.body,
      signal: opts.signal,
    });
    const body = await res.text();
    return { status: res.status, body, source: "zenrows", url: opts.url };
  }
}
