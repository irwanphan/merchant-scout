import stringSimilarity from "string-similarity";
import type { AnomalyContext, AnomalyOutcome, AnomalyRule } from "./types";
import type { RawListing } from "../types";

export class PriceGuardRule implements AnomalyRule {
  readonly name = "price_guard";

  evaluate(listing: RawListing, ctx: AnomalyContext): AnomalyOutcome {
    const min = ctx.product.minPrice;
    const max = ctx.product.maxPrice;
    if (min != null && listing.price < min) {
      return { isAnomaly: true, reason: "below_min_guard" };
    }
    if (max != null && listing.price > max) {
      return { isAnomaly: true, reason: "above_max_guard" };
    }
    return { isAnomaly: false };
  }
}

export class IqrOutlierRule implements AnomalyRule {
  readonly name = "iqr_outlier";

  constructor(private readonly multiplier = 1.5) {}

  evaluate(listing: RawListing, ctx: AnomalyContext): AnomalyOutcome {
    const prices = [...ctx.cohortPrices].sort((a, b) => a - b);
    if (prices.length < 4) return { isAnomaly: false };
    const q1 = quantile(prices, 0.25);
    const q3 = quantile(prices, 0.75);
    const iqr = q3 - q1;
    const lower = q1 - this.multiplier * iqr;
    const upper = q3 + this.multiplier * iqr;
    if (listing.price < lower || listing.price > upper) {
      return { isAnomaly: true, reason: "iqr_outlier" };
    }
    return { isAnomaly: false };
  }
}

export class TitleMatchRule implements AnomalyRule {
  readonly name = "title_match";

  constructor(private readonly threshold = 0.45) {}

  evaluate(listing: RawListing, ctx: AnomalyContext): AnomalyOutcome {
    const haystack = listing.title.toLowerCase();
    const needles = [ctx.product.name, ctx.keyword, ...(ctx.product.keywords ?? [])]
      .filter(Boolean)
      .map((s) => s.toLowerCase());

    let best = 0;
    for (const needle of needles) {
      const sim = stringSimilarity.compareTwoStrings(haystack, needle);
      if (sim > best) best = sim;
    }
    if (best < this.threshold) {
      return { isAnomaly: true, reason: "title_mismatch", titleSimilarity: best };
    }
    return { isAnomaly: false, titleSimilarity: best };
  }
}

export class NoStockRule implements AnomalyRule {
  readonly name = "no_stock";
  evaluate(listing: RawListing): AnomalyOutcome {
    if (listing.stock != null && listing.stock <= 0) {
      return { isAnomaly: true, reason: "no_stock" };
    }
    return { isAnomaly: false };
  }
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Composite rule: jalankan semua rule berurutan.
 * Pertama yang menandai anomaly menang. Title similarity tetap dipropagasi.
 */
export class AnomalyRuleSet {
  constructor(private readonly rules: AnomalyRule[]) {}

  static default(): AnomalyRuleSet {
    return new AnomalyRuleSet([
      new TitleMatchRule(),
      new PriceGuardRule(),
      new IqrOutlierRule(),
      new NoStockRule(),
    ]);
  }

  evaluate(listing: RawListing, ctx: AnomalyContext): AnomalyOutcome {
    let titleSimilarity: number | undefined;
    for (const rule of this.rules) {
      const out = rule.evaluate(listing, ctx);
      if (out.titleSimilarity != null) titleSimilarity = out.titleSimilarity;
      if (out.isAnomaly) return { ...out, titleSimilarity };
    }
    return { isAnomaly: false, titleSimilarity };
  }
}
