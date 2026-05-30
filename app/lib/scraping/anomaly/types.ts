import type { Product } from "../../db/schema";
import type { RawListing } from "../types";

export interface AnomalyContext {
  product: Product;
  /** Median harga listing wajar (untuk IQR rule). */
  cohortPrices: number[];
  keyword: string;
}

export interface AnomalyOutcome {
  isAnomaly: boolean;
  reason?:
    | "below_min_guard"
    | "above_max_guard"
    | "iqr_outlier"
    | "title_mismatch"
    | "no_stock";
  titleSimilarity?: number;
}

export interface AnomalyRule {
  readonly name: string;
  evaluate(listing: RawListing, ctx: AnomalyContext): AnomalyOutcome;
}
