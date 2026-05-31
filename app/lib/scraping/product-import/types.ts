import type { MarketplaceCode } from "../../constants";

/**
 * Hasil ekstraksi metadata produk dari halaman PDP marketplace.
 * Semua field opsional kecuali `sourceUrl` dan `marketplace` — importer
 * mengisi sebanyak yang bisa dia dapatkan, sisanya dilengkapi user.
 */
export interface ImportedProduct {
  marketplace: MarketplaceCode;
  sourceUrl: string;
  externalId?: string | null;
  name?: string | null;
  brandName?: string | null;
  categoryHint?: string | null;
  variant?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  price?: number | null;
  currency?: string | null;
  sku?: string | null;
  storeName?: string | null;
  storeSlug?: string | null;
  /** Warning yang ditemukan saat parsing (mis. JSON-LD kosong). */
  warnings: string[];
  /** Strategi HTTP yang dipakai (untuk debugging quota ZenRows). */
  strategyUsed: "direct" | "zenrows";
}

export interface ProductImporter {
  readonly marketplace: MarketplaceCode;
  /** Apakah importer ini bisa menangani URL tertentu. */
  canHandle(url: URL): boolean;
  fetch(url: string): Promise<ImportedProduct>;
}
