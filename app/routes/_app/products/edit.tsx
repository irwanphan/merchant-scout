import { useState } from "react";
import { eq } from "drizzle-orm";
import { Form, redirect, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/edit";
import { db } from "~/lib/db";
import { products } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import {
  ProductFormFields,
  productToFormState,
  type ProductFieldErrors,
  type ProductFormState,
} from "~/components/forms/product-form";

type ActionResult = { errors: ProductFieldErrors; formError?: string };

export async function loader({ params }: Route.LoaderArgs) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Response("Invalid id", { status: 400 });
  }

  const [product, brandRows, categoryRows] = await Promise.all([
    db.query.products.findFirst({ where: eq(products.id, id) }),
    db.query.brands.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
    db.query.productCategories.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
  ]);
  if (!product) throw new Response("Not found", { status: 404 });

  return { product, brands: brandRows, categories: categoryRows };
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
  isActive: z
    .union([z.literal("true"), z.literal("false")])
    .transform((v) => v === "true")
    .default(true),
});

export async function action({ request, params }: Route.ActionArgs): Promise<ActionResult> {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return { errors: {}, formError: "ID tidak valid" };
  }

  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as ProductFieldErrors };
  }
  const data = parsed.data;
  try {
    const updated = await db
      .update(products)
      .set({
        name: data.name,
        sku: data.sku,
        variant: data.variant || null,
        brandId: data.brandId,
        categoryId: data.categoryId,
        keywords: data.keywords
          ? data.keywords.split(",").map((s) => s.trim()).filter(Boolean)
          : [],
        referencePrice: data.referencePrice ?? null,
        minPrice: data.minPrice ?? null,
        maxPrice: data.maxPrice ?? null,
        isActive: data.isActive,
      })
      .where(eq(products.id, id))
      .returning({ id: products.id });

    if (updated.length === 0) {
      return { errors: {}, formError: "Produk tidak ditemukan saat update." };
    }
  } catch (err) {
    if (isUniqueViolation(err, "products_sku_unique")) {
      return {
        errors: {
          sku: ["SKU sudah dipakai untuk brand ini. Ganti ke nilai lain."],
        },
      };
    }
    return {
      errors: {},
      formError: err instanceof Error ? err.message : "Gagal menyimpan produk",
    };
  }
  throw redirect(`/products/${id}`);
}

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const cause = (err as { cause?: { code?: string; constraint_name?: string } })?.cause;
  if (!cause || cause.code !== "23505") return false;
  return constraint ? cause.constraint_name === constraint : true;
}

export default function EditProduct({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isSubmitting = nav.state === "submitting";

  const [form, setForm] = useState<ProductFormState>(() =>
    productToFormState(loaderData.product)
  );

  const onChange = <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Edit: ${loaderData.product.name}`}
        description={`SKU ${loaderData.product.sku}`}
      />

      <Form method="post">
        <ProductFormFields
          value={form}
          onChange={onChange}
          brands={loaderData.brands}
          categories={loaderData.categories}
          errors={actionData?.errors}
          formError={actionData?.formError}
          showActive
          submitLabel="Simpan perubahan"
          isSubmitting={isSubmitting}
          cancelHref={`/products/${loaderData.product.id}`}
        />
      </Form>
    </div>
  );
}
