import { relations } from "drizzle-orm";
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

export const marketplaceEnum = pgEnum("marketplace_code", [
  "tokopedia",
  "shopee",
  "blibli",
  "lazada",
  "tiktok",
]);

export const storeTierEnum = pgEnum("store_tier", [
  "official",
  "gold",
  "regular",
  "unverified",
]);

export const jobStatusEnum = pgEnum("job_status", [
  "queued",
  "running",
  "succeeded",
  "failed",
  "partial",
]);

export const anomalyReasonEnum = pgEnum("anomaly_reason", [
  "below_min_guard",
  "above_max_guard",
  "iqr_outlier",
  "title_mismatch",
  "no_stock",
  "manual",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "generating",
  "ready",
  "failed",
]);

export const userRoleEnum = pgEnum("user_role", ["admin", "viewer"]);

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: varchar("name", { length: 120 }).notNull(),
  role: userRoleEnum("role").notNull().default("admin"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  slug: varchar("slug", { length: 140 }).notNull().unique(),
  isOwn: boolean("is_own").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const productCategories = pgTable("product_categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 120 }).notNull().unique(),
  slug: varchar("slug", { length: 140 }).notNull().unique(),
});

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    brandId: integer("brand_id")
      .notNull()
      .references(() => brands.id, { onDelete: "restrict" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => productCategories.id, { onDelete: "restrict" }),
    sku: varchar("sku", { length: 140 }).notNull(),
    name: varchar("name", { length: 255 }).notNull(),
    variant: varchar("variant", { length: 120 }),
    keywords: jsonb("keywords").$type<string[]>().notNull().default([]),
    referencePrice: doublePrecision("reference_price"),
    minPrice: doublePrecision("min_price"),
    maxPrice: doublePrecision("max_price"),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    skuUnique: uniqueIndex("products_sku_unique").on(t.brandId, t.sku),
    nameIdx: index("products_name_idx").on(t.name),
  })
);

export const productEquivalents = pgTable(
  "product_equivalents",
  {
    id: serial("id").primaryKey(),
    productAId: integer("product_a_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    productBId: integer("product_b_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    pair: uniqueIndex("product_equivalents_pair_unique").on(t.productAId, t.productBId),
  })
);

export const marketplaces = pgTable("marketplaces", {
  id: serial("id").primaryKey(),
  code: marketplaceEnum("code").notNull().unique(),
  name: varchar("name", { length: 80 }).notNull(),
  baseUrl: varchar("base_url", { length: 255 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
});

export const stores = pgTable(
  "stores",
  {
    id: serial("id").primaryKey(),
    marketplaceId: integer("marketplace_id")
      .notNull()
      .references(() => marketplaces.id, { onDelete: "cascade" }),
    externalId: varchar("external_id", { length: 255 }).notNull(),
    slug: varchar("slug", { length: 255 }),
    name: varchar("name", { length: 255 }).notNull(),
    url: varchar("url", { length: 500 }),
    tier: storeTierEnum("tier").notNull().default("regular"),
    isActive: boolean("is_active").notNull().default(true),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    storeUnique: uniqueIndex("stores_marketplace_external_unique").on(
      t.marketplaceId,
      t.externalId
    ),
  })
);

export const scrapeTargets = pgTable(
  "scrape_targets",
  {
    id: serial("id").primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    marketplaceId: integer("marketplace_id")
      .notNull()
      .references(() => marketplaces.id, { onDelete: "cascade" }),
    storeId: integer("store_id").references(() => stores.id, { onDelete: "cascade" }),
    keyword: varchar("keyword", { length: 255 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    targetUnique: uniqueIndex("scrape_targets_unique").on(
      t.productId,
      t.marketplaceId,
      t.storeId,
      t.keyword
    ),
  })
);

export const scrapeJobs = pgTable(
  "scrape_jobs",
  {
    id: serial("id").primaryKey(),
    targetId: integer("target_id").references(() => scrapeTargets.id, {
      onDelete: "set null",
    }),
    marketplaceId: integer("marketplace_id")
      .notNull()
      .references(() => marketplaces.id, { onDelete: "cascade" }),
    status: jobStatusEnum("status").notNull().default("queued"),
    strategy: varchar("strategy", { length: 32 }).notNull().default("tiered"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    itemsFound: integer("items_found").notNull().default(0),
    itemsAccepted: integer("items_accepted").notNull().default(0),
    error: text("error"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    statusIdx: index("scrape_jobs_status_idx").on(t.status),
    createdIdx: index("scrape_jobs_created_idx").on(t.createdAt),
  })
);

export const listings = pgTable(
  "listings",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id").references(() => scrapeJobs.id, { onDelete: "set null" }),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    marketplaceId: integer("marketplace_id")
      .notNull()
      .references(() => marketplaces.id, { onDelete: "cascade" }),
    storeId: integer("store_id").references(() => stores.id, { onDelete: "set null" }),
    externalId: varchar("external_id", { length: 255 }).notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    imageUrl: text("image_url"),
    currency: varchar("currency", { length: 8 }).notNull().default("IDR"),
    price: doublePrecision("price").notNull(),
    originalPrice: doublePrecision("original_price"),
    soldCount: integer("sold_count").notNull().default(0),
    rating: doublePrecision("rating"),
    reviewCount: integer("review_count").notNull().default(0),
    stock: integer("stock"),
    location: varchar("location", { length: 120 }),
    raw: jsonb("raw").$type<Record<string, unknown>>(),
    titleSimilarity: doublePrecision("title_similarity"),
    isAnomaly: boolean("is_anomaly").notNull().default(false),
    anomalyReason: anomalyReasonEnum("anomaly_reason"),
    seenAt: timestamp("seen_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => ({
    listingExternalUnique: uniqueIndex("listings_external_unique").on(
      t.marketplaceId,
      t.externalId
    ),
    productIdx: index("listings_product_idx").on(t.productId, t.seenAt),
  })
);

export const listingSnapshots = pgTable(
  "listing_snapshots",
  {
    id: serial("id").primaryKey(),
    listingId: integer("listing_id")
      .notNull()
      .references(() => listings.id, { onDelete: "cascade" }),
    capturedAt: timestamp("captured_at", { withTimezone: true }).defaultNow().notNull(),
    price: doublePrecision("price").notNull(),
    originalPrice: doublePrecision("original_price"),
    soldCount: integer("sold_count").notNull().default(0),
    stock: integer("stock"),
    rating: doublePrecision("rating"),
    reviewCount: integer("review_count").notNull().default(0),
    isAnomaly: boolean("is_anomaly").notNull().default(false),
    anomalyReason: anomalyReasonEnum("anomaly_reason"),
  },
  (t) => ({
    listingIdx: index("listing_snapshots_listing_idx").on(t.listingId, t.capturedAt),
  })
);

export const reports = pgTable("reports", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 255 }).notNull(),
  periodStart: timestamp("period_start", { withTimezone: true }).notNull(),
  periodEnd: timestamp("period_end", { withTimezone: true }).notNull(),
  status: reportStatusEnum("status").notNull().default("generating"),
  excelPath: text("excel_path"),
  pdfPath: text("pdf_path"),
  summary: jsonb("summary").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const settings = pgTable("settings", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: jsonb("value").$type<unknown>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const brandsRelations = relations(brands, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  brand: one(brands, { fields: [products.brandId], references: [brands.id] }),
  category: one(productCategories, {
    fields: [products.categoryId],
    references: [productCategories.id],
  }),
  listings: many(listings),
  targets: many(scrapeTargets),
}));

export const marketplacesRelations = relations(marketplaces, ({ many }) => ({
  stores: many(stores),
  targets: many(scrapeTargets),
  listings: many(listings),
}));

export const storesRelations = relations(stores, ({ one, many }) => ({
  marketplace: one(marketplaces, {
    fields: [stores.marketplaceId],
    references: [marketplaces.id],
  }),
  listings: many(listings),
}));

export const scrapeTargetsRelations = relations(scrapeTargets, ({ one, many }) => ({
  product: one(products, { fields: [scrapeTargets.productId], references: [products.id] }),
  marketplace: one(marketplaces, {
    fields: [scrapeTargets.marketplaceId],
    references: [marketplaces.id],
  }),
  store: one(stores, { fields: [scrapeTargets.storeId], references: [stores.id] }),
  jobs: many(scrapeJobs),
}));

export const scrapeJobsRelations = relations(scrapeJobs, ({ one, many }) => ({
  target: one(scrapeTargets, {
    fields: [scrapeJobs.targetId],
    references: [scrapeTargets.id],
  }),
  marketplace: one(marketplaces, {
    fields: [scrapeJobs.marketplaceId],
    references: [marketplaces.id],
  }),
  listings: many(listings),
}));

export const listingsRelations = relations(listings, ({ one, many }) => ({
  job: one(scrapeJobs, { fields: [listings.jobId], references: [scrapeJobs.id] }),
  product: one(products, { fields: [listings.productId], references: [products.id] }),
  marketplace: one(marketplaces, {
    fields: [listings.marketplaceId],
    references: [marketplaces.id],
  }),
  store: one(stores, { fields: [listings.storeId], references: [stores.id] }),
  snapshots: many(listingSnapshots),
}));

export const listingSnapshotsRelations = relations(listingSnapshots, ({ one }) => ({
  listing: one(listings, {
    fields: [listingSnapshots.listingId],
    references: [listings.id],
  }),
}));

export type Product = typeof products.$inferSelect;
export type NewProduct = typeof products.$inferInsert;
export type ProductCategory = typeof productCategories.$inferSelect;
export type Brand = typeof brands.$inferSelect;
export type Marketplace = typeof marketplaces.$inferSelect;
export type Store = typeof stores.$inferSelect;
export type NewStore = typeof stores.$inferInsert;
export type Listing = typeof listings.$inferSelect;
export type NewListing = typeof listings.$inferInsert;
export type ScrapeTarget = typeof scrapeTargets.$inferSelect;
export type ScrapeJob = typeof scrapeJobs.$inferSelect;
export type Report = typeof reports.$inferSelect;
