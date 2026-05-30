import { Form, Link, redirect, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { scrapeTargets } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/input";
import { Button } from "~/components/ui/button";

export async function loader(_args: Route.LoaderArgs) {
  const [productList, marketplaceList, storeList] = await Promise.all([
    db.query.products.findMany({
      with: { brand: true },
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
    db.query.marketplaces.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
    db.query.stores.findMany({
      with: { marketplace: true },
      orderBy: (t, { asc }) => [asc(t.name)],
    }),
  ]);
  return { products: productList, marketplaces: marketplaceList, stores: storeList };
}

const schema = z.object({
  productId: z.coerce.number().int().positive(),
  marketplaceId: z.coerce.number().int().positive(),
  storeId: z
    .union([z.coerce.number().int().positive(), z.literal("")])
    .transform((v) => (v === "" ? null : v))
    .nullable(),
  keyword: z.string().min(1).max(255),
  isActive: z.coerce.boolean().optional().default(true),
});

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const raw = Object.fromEntries(form);
  const parsed = schema.safeParse({ ...raw, isActive: raw.isActive === "on" });
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };
  const data = parsed.data;
  await db.insert(scrapeTargets).values({
    productId: data.productId,
    marketplaceId: data.marketplaceId,
    storeId: data.storeId,
    keyword: data.keyword,
    isActive: data.isActive,
  });
  throw redirect("/targets");
}

export default function NewTarget({ loaderData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isSubmitting = nav.state === "submitting";

  return (
    <div>
      <PageHeader
        title="Tambah scrape target"
        description="Tentukan kombinasi yang akan di-scrape mingguan."
      />
      <Form method="post">
        <Card>
          <CardHeader title="Detail target" />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Produk" htmlFor="productId" required>
              <Select id="productId" name="productId" required>
                <option value="">-- pilih --</option>
                {loaderData.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.brand.name} — {p.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Marketplace" htmlFor="marketplaceId" required>
              <Select id="marketplaceId" name="marketplaceId" required>
                <option value="">-- pilih --</option>
                {loaderData.marketplaces.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Store (opsional)"
              htmlFor="storeId"
              hint="Kosongkan jika scrape semua dealer untuk produk ini."
            >
              <Select id="storeId" name="storeId">
                <option value="">(semua dealer)</option>
                {loaderData.stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.marketplace.name} — {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Keyword pencarian" htmlFor="keyword" required>
              <Input id="keyword" name="keyword" required placeholder="Adata Legend 800 1TB" />
            </Field>
            <div className="md:col-span-2 flex items-center gap-2">
              <input id="isActive" name="isActive" type="checkbox" defaultChecked className="h-4 w-4" />
              <label htmlFor="isActive" className="text-sm">
                Aktifkan target ini sekarang
              </label>
            </div>
          </CardBody>
          <CardFooter>
            <Link to="/targets">
              <Button variant="secondary" type="button">
                Batal
              </Button>
            </Link>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Menyimpan…" : "Simpan"}
            </Button>
          </CardFooter>
        </Card>
      </Form>
    </div>
  );
}
