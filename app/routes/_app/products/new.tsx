import { Form, Link, redirect, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { brands, productCategories, products } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/input";
import { Button } from "~/components/ui/button";

export async function loader(_args: Route.LoaderArgs) {
  const [brandRows, categoryRows] = await Promise.all([
    db.query.brands.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
    db.query.productCategories.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
  ]);
  return { brands: brandRows, categories: categoryRows };
}

const schema = z.object({
  name: z.string().min(1).max(255),
  sku: z.string().min(1).max(140),
  variant: z.string().max(120).optional().nullable(),
  brandId: z.coerce.number().int().positive(),
  categoryId: z.coerce.number().int().positive(),
  keywords: z.string().optional().default(""),
  referencePrice: z.coerce.number().nonnegative().optional().nullable(),
  minPrice: z.coerce.number().nonnegative().optional().nullable(),
  maxPrice: z.coerce.number().nonnegative().optional().nullable(),
});

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors };
  }
  const data = parsed.data;
  await db.insert(products).values({
    name: data.name,
    sku: data.sku,
    variant: data.variant || null,
    brandId: data.brandId,
    categoryId: data.categoryId,
    keywords: data.keywords ? data.keywords.split(",").map((s) => s.trim()).filter(Boolean) : [],
    referencePrice: data.referencePrice ?? null,
    minPrice: data.minPrice ?? null,
    maxPrice: data.maxPrice ?? null,
  });
  throw redirect("/products");
}

export default function NewProduct({ loaderData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isSubmitting = nav.state === "submitting";

  return (
    <div>
      <PageHeader
        title="Tambah produk"
        description="Daftarkan SKU baru untuk mulai dipantau."
      />
      <Form method="post">
        <Card>
          <CardHeader title="Detail produk" />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Nama produk" htmlFor="name" required>
              <Input id="name" name="name" placeholder="Adata Legend 800 1TB" required />
            </Field>
            <Field label="SKU" htmlFor="sku" required>
              <Input id="sku" name="sku" placeholder="ADT-LGD800-1T" required />
            </Field>
            <Field label="Brand" htmlFor="brandId" required>
              <Select id="brandId" name="brandId" required>
                <option value="">-- pilih --</option>
                {loaderData.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Kategori" htmlFor="categoryId" required>
              <Select id="categoryId" name="categoryId" required>
                <option value="">-- pilih --</option>
                {loaderData.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Variant" htmlFor="variant" hint="Opsional, mis. 1TB / 2TB">
              <Input id="variant" name="variant" placeholder="1TB" />
            </Field>
            <Field
              label="Keywords"
              htmlFor="keywords"
              hint="Pisahkan dengan koma. Untuk filter judul listing."
            >
              <Input id="keywords" name="keywords" placeholder="Adata, Legend 800, NVMe" />
            </Field>
            <Field label="Harga referensi (IDR)" htmlFor="referencePrice">
              <Input id="referencePrice" name="referencePrice" type="number" min="0" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Min wajar" htmlFor="minPrice" hint="Filter listing tipu-tipu (terlalu murah)">
                <Input id="minPrice" name="minPrice" type="number" min="0" />
              </Field>
              <Field label="Max wajar" htmlFor="maxPrice" hint="Filter listing keliru (terlalu mahal)">
                <Input id="maxPrice" name="maxPrice" type="number" min="0" />
              </Field>
            </div>
          </CardBody>
          <CardFooter>
            <Link to="/products">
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
