import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { listings, products, marketplaces, brands } from "../db/schema";

export interface ProductPriceSummary {
  productId: number;
  productName: string;
  brandName: string;
  isOwn: boolean;
  marketplaceCode: string;
  marketplaceName: string;
  listingCount: number;
  medianPrice: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  totalSold: number;
}

export class InsightsService {
  async productPriceSummary(periodStart: Date, periodEnd: Date): Promise<ProductPriceSummary[]> {
    const rows = await db
      .select({
        productId: listings.productId,
        productName: products.name,
        brandName: brands.name,
        isOwn: brands.isOwn,
        marketplaceCode: marketplaces.code,
        marketplaceName: marketplaces.name,
        listingCount: sql<number>`count(*)`.mapWith(Number),
        medianPrice:
          sql<number>`percentile_cont(0.5) within group (order by ${listings.price})`.mapWith(
            Number
          ),
        minPrice: sql<number>`min(${listings.price})`.mapWith(Number),
        maxPrice: sql<number>`max(${listings.price})`.mapWith(Number),
        totalSold: sql<number>`coalesce(sum(${listings.soldCount}), 0)`.mapWith(Number),
      })
      .from(listings)
      .innerJoin(products, eq(products.id, listings.productId))
      .innerJoin(brands, eq(brands.id, products.brandId))
      .innerJoin(marketplaces, eq(marketplaces.id, listings.marketplaceId))
      .where(
        and(
          eq(listings.isAnomaly, false),
          gte(listings.seenAt, periodStart),
          lte(listings.seenAt, periodEnd)
        )
      )
      .groupBy(
        listings.productId,
        products.name,
        brands.name,
        brands.isOwn,
        marketplaces.code,
        marketplaces.name
      )
      .orderBy(desc(sql`count(*)`));

    return rows;
  }

  async dashboardKpi(periodStart: Date, periodEnd: Date) {
    const [row] = await db
      .select({
        totalListings: sql<number>`count(*)`.mapWith(Number),
        anomalyCount: sql<number>`count(*) filter (where ${listings.isAnomaly} = true)`.mapWith(
          Number
        ),
        uniqueProducts: sql<number>`count(distinct ${listings.productId})`.mapWith(Number),
        uniqueStores: sql<number>`count(distinct ${listings.storeId})`.mapWith(Number),
        avgPrice: sql<number>`avg(${listings.price}) filter (where ${listings.isAnomaly} = false)`.mapWith(
          Number
        ),
      })
      .from(listings)
      .where(and(gte(listings.seenAt, periodStart), lte(listings.seenAt, periodEnd)));
    return row;
  }
}

export const insightsService = new InsightsService();
