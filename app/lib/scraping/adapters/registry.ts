import type { MarketplaceCode } from "../../constants";
import { HttpClient } from "../http-client";
import type { MarketplaceAdapter } from "../types";
import { BlibliAdapter } from "./blibli";
import { LazadaAdapter } from "./lazada";
import { ShopeeAdapter } from "./shopee";
import { TiktokAdapter } from "./tiktok";
import { TokopediaAdapter } from "./tokopedia";

/**
 * Factory pattern.
 *
 * SOLID:
 * - DIP: caller bergantung ke abstraksi MarketplaceAdapter, bukan implementasi.
 * - OCP: tambah marketplace baru = tambah class + tambah satu case di sini.
 */
export class AdapterRegistry {
  private readonly map: Map<MarketplaceCode, MarketplaceAdapter>;

  constructor(http: HttpClient) {
    this.map = new Map<MarketplaceCode, MarketplaceAdapter>([
      ["tokopedia", new TokopediaAdapter(http)],
      ["shopee", new ShopeeAdapter(http)],
      ["blibli", new BlibliAdapter(http)],
      ["lazada", new LazadaAdapter(http)],
      ["tiktok", new TiktokAdapter(http)],
    ]);
  }

  static fromEnv(): AdapterRegistry {
    return new AdapterRegistry(HttpClient.fromEnv());
  }

  get(code: MarketplaceCode): MarketplaceAdapter {
    const adapter = this.map.get(code);
    if (!adapter) throw new Error(`Marketplace adapter tidak ditemukan: ${code}`);
    return adapter;
  }

  all(): MarketplaceAdapter[] {
    return Array.from(this.map.values());
  }
}
