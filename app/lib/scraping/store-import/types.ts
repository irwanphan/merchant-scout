import type { MarketplaceCode } from "../../constants";
import type { StoreTier } from "../../constants";

/**
 * Hasil ekstraksi metadata toko dari halaman shop marketplace.
 * Semua field opsional kecuali identitas dasar; sisanya dilengkapi user.
 */
export interface ImportedStore {
  marketplace: MarketplaceCode;
  sourceUrl: string;
  /** ID internal toko di marketplace (mis. numeric shop_id Tokopedia). */
  externalId?: string | null;
  /** Slug toko di URL marketplace (mis. "adata-official"). */
  slug?: string | null;
  name?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  location?: string | null;
  /** Tier hasil deteksi badge official/power merchant. Default "regular". */
  tier?: StoreTier;
  warnings: string[];
  strategyUsed: "direct" | "zenrows";
}

export interface StoreImporter {
  readonly marketplace: MarketplaceCode;
  canHandle(url: URL): boolean;
  fetch(url: string): Promise<ImportedStore>;
}
