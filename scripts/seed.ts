import "dotenv/config";
import { db } from "../app/lib/db";
import {
  brands,
  marketplaces,
  productCategories,
  users,
} from "../app/lib/db/schema";
import { MARKETPLACE_BASE_URLS, MARKETPLACE_LABELS, MARKETPLACE_CODES } from "../app/lib/constants";
import { hashPassword } from "../app/lib/services/auth.service";

async function seed() {
  console.log("Seeding marketplaces...");
  for (const code of MARKETPLACE_CODES) {
    await db
      .insert(marketplaces)
      .values({
        code,
        name: MARKETPLACE_LABELS[code],
        baseUrl: MARKETPLACE_BASE_URLS[code],
        isActive: code !== "tiktok",
      })
      .onConflictDoNothing({ target: marketplaces.code });
  }

  console.log("Seeding brands...");
  const initialBrands = [
    { name: "Adata", slug: "adata", isOwn: true },
    { name: "Team Group", slug: "team-group", isOwn: false },
    { name: "Kingston", slug: "kingston", isOwn: false },
    { name: "Corsair", slug: "corsair", isOwn: false },
    { name: "Samsung", slug: "samsung", isOwn: false },
    { name: "WD", slug: "wd", isOwn: false },
  ];
  for (const b of initialBrands) {
    await db.insert(brands).values(b).onConflictDoNothing({ target: brands.slug });
  }

  console.log("Seeding categories...");
  const cats = [
    { name: "SSD NVMe", slug: "ssd-nvme" },
    { name: "SSD SATA", slug: "ssd-sata" },
    { name: "RAM DDR4", slug: "ram-ddr4" },
    { name: "RAM DDR5", slug: "ram-ddr5" },
    { name: "Power Supply", slug: "psu" },
    { name: "External SSD", slug: "external-ssd" },
  ];
  for (const c of cats) {
    await db.insert(productCategories).values(c).onConflictDoNothing({ target: productCategories.slug });
  }

  console.log("Seeding default admin user (admin@merchant.local / admin12345)...");
  const passwordHash = await hashPassword("admin12345");
  await db
    .insert(users)
    .values({
      email: "admin@merchant.local",
      passwordHash,
      name: "Administrator",
      role: "admin",
    })
    .onConflictDoNothing({ target: users.email });

  console.log("Done.");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
