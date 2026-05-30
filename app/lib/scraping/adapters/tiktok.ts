import type { RawListing, ScrapeContext, ScrapeResult } from "../types";
import { BaseMarketplaceAdapter } from "./base";

/**
 * Adapter TikTok Shop.
 *
 * PERINGATAN: TikTok Shop punya signature obfuscation paling ketat.
 * Pendekatan yang lebih realistis di production:
 *  - Gunakan Apify actor "tiktok-shop-scraper" (third-party)
 *  - Atau gunakan Playwright yang menjalankan tiktok.com session aktif
 *
 * Skeleton ini sengaja dibiarkan minimal — disarankan defer ke fase berikutnya.
 */
export class TiktokAdapter extends BaseMarketplaceAdapter {
  readonly code = "tiktok" as const;

  protected async searchInternal(
    ctx: ScrapeContext,
    warnings: string[]
  ): Promise<{ listings: RawListing[]; strategyUsed: ScrapeResult["strategyUsed"] }> {
    warnings.push(
      "TikTok Shop adapter belum aktif — disarankan tunda hingga PoC marketplace lain selesai."
    );
    return { listings: [], strategyUsed: "direct" };
  }
}
