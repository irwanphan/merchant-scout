import { HttpClient } from "../http-client";
import { TokopediaStoreImporter } from "./tokopedia";
import type { StoreImporter } from "./types";

/**
 * Factory + URL-dispatch registry untuk store importer.
 *
 * SOLID:
 * - OCP: tambah marketplace baru = bikin class baru + register di constructor.
 * - DIP: caller bergantung ke abstraksi StoreImporter.
 */
export class StoreImporterRegistry {
  private readonly importers: StoreImporter[];

  constructor(http: HttpClient) {
    this.importers = [
      new TokopediaStoreImporter(http),
      // TODO: ShopeeStoreImporter, BlibliStoreImporter, LazadaStoreImporter
    ];
  }

  static fromEnv(): StoreImporterRegistry {
    return new StoreImporterRegistry(HttpClient.fromEnv());
  }

  resolve(rawUrl: string): StoreImporter | null {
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
