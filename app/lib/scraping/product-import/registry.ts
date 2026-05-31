import { HttpClient } from "../http-client";
import { TokopediaProductImporter } from "./tokopedia";
import type { ProductImporter } from "./types";

/**
 * Factory + URL-dispatch registry untuk importer PDP.
 *
 * SOLID:
 * - OCP: tambah marketplace baru = bikin class baru + register di constructor.
 * - DIP: caller (route /products/import) bergantung ke `ProductImporter`,
 *   bukan ke implementasi.
 */
export class ProductImporterRegistry {
  private readonly importers: ProductImporter[];

  constructor(http: HttpClient) {
    this.importers = [
      new TokopediaProductImporter(http),
      // TODO: ShopeeProductImporter, BlibliProductImporter, LazadaProductImporter
    ];
  }

  static fromEnv(): ProductImporterRegistry {
    return new ProductImporterRegistry(HttpClient.fromEnv());
  }

  /** Cari importer berdasarkan URL. Return null bila tak ada yang cocok. */
  resolve(rawUrl: string): ProductImporter | null {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return null;
    }
    return this.importers.find((i) => i.canHandle(url)) ?? null;
  }

  supportedHosts(): string[] {
    return ["tokopedia.com"];
  }
}
