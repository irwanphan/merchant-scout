export const MARKETPLACE_CODES = [
  "tokopedia",
  "shopee",
  "blibli",
  "lazada",
  "tiktok",
] as const;

export type MarketplaceCode = (typeof MARKETPLACE_CODES)[number];

export const MARKETPLACE_LABELS: Record<MarketplaceCode, string> = {
  tokopedia: "Tokopedia",
  shopee: "Shopee",
  blibli: "Blibli",
  lazada: "Lazada",
  tiktok: "TikTok Shop",
};

export const MARKETPLACE_BASE_URLS: Record<MarketplaceCode, string> = {
  tokopedia: "https://www.tokopedia.com",
  shopee: "https://shopee.co.id",
  blibli: "https://www.blibli.com",
  lazada: "https://www.lazada.co.id",
  tiktok: "https://www.tiktok.com",
};

export const STORE_TIERS = ["official", "gold", "regular", "unverified"] as const;
export type StoreTier = (typeof STORE_TIERS)[number];

export const STORE_TIER_LABELS: Record<StoreTier, string> = {
  official: "Official Store",
  gold: "Gold/Mall",
  regular: "Regular",
  unverified: "Unverified",
};

export const JOB_STATUSES = [
  "queued",
  "running",
  "succeeded",
  "failed",
  "partial",
] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const ANOMALY_REASONS = [
  "below_min_guard",
  "above_max_guard",
  "iqr_outlier",
  "title_mismatch",
  "no_stock",
  "manual",
] as const;
export type AnomalyReason = (typeof ANOMALY_REASONS)[number];

export const ANOMALY_REASON_LABELS: Record<AnomalyReason, string> = {
  below_min_guard: "Di bawah harga minimum",
  above_max_guard: "Di atas harga maksimum",
  iqr_outlier: "Outlier statistik (IQR)",
  title_mismatch: "Judul listing tidak match",
  no_stock: "Stok kosong",
  manual: "Ditandai manual",
};

export const SCRAPER_STRATEGIES = ["tiered", "direct", "zenrows"] as const;
export type ScraperStrategy = (typeof SCRAPER_STRATEGIES)[number];
