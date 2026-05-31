import { useEffect, useState } from "react";
import { Form, Link, redirect, useFetcher, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { products } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import type { ImportResponse } from "./import";

type FieldErrors = Partial<Record<keyof FormState, string[]>>;
type ActionResult = { errors: FieldErrors; formError?: string };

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

export async function action({ request }: Route.ActionArgs): Promise<ActionResult> {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as FieldErrors };
  }
  const data = parsed.data;
  try {
    await db.insert(products).values({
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
    });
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
  throw redirect("/products");
}

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const cause = (err as { cause?: { code?: string; constraint_name?: string } })?.cause;
  if (!cause || cause.code !== "23505") return false;
  return constraint ? cause.constraint_name === constraint : true;
}

interface FormState {
  name: string;
  sku: string;
  variant: string;
  brandId: string;
  categoryId: string;
  keywords: string;
  referencePrice: string;
  minPrice: string;
  maxPrice: string;
}

const emptyForm: FormState = {
  name: "",
  sku: "",
  variant: "",
  brandId: "",
  categoryId: "",
  keywords: "",
  referencePrice: "",
  minPrice: "",
  maxPrice: "",
};

export default function NewProduct({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const importer = useFetcher<ImportResponse>();
  const isSubmitting = nav.state === "submitting";
  const isImporting = importer.state !== "idle";
  const errors = actionData?.errors ?? {};
  const formError = actionData?.formError;
  const fieldError = (key: keyof FormState): string | undefined => errors[key]?.[0];

  const [form, setForm] = useState<FormState>(emptyForm);
  const [importMeta, setImportMeta] = useState<{
    brandName?: string | null;
    categoryName?: string | null;
    imageUrl?: string | null;
    storeName?: string | null;
    marketplace?: string;
    strategyUsed?: "direct" | "zenrows";
    warnings?: string[];
  } | null>(null);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (importer.state !== "idle") return;
    const result = importer.data;
    if (!result?.ok || !result.data) return;
    const d = result.data;
    setForm((prev) => ({
      ...prev,
      name: d.name ?? prev.name,
      sku: d.sku ?? prev.sku,
      keywords: d.keywords || prev.keywords,
      referencePrice: d.referencePrice != null ? String(d.referencePrice) : prev.referencePrice,
      minPrice: d.minPrice != null ? String(d.minPrice) : prev.minPrice,
      maxPrice: d.maxPrice != null ? String(d.maxPrice) : prev.maxPrice,
      brandId: d.brandId != null ? String(d.brandId) : prev.brandId,
      categoryId: d.categoryId != null ? String(d.categoryId) : prev.categoryId,
    }));
    setImportMeta({
      brandName: d.brandName,
      categoryName: d.categoryName,
      imageUrl: d.imageUrl,
      storeName: d.storeName,
      marketplace: d.marketplace,
      strategyUsed: d.strategyUsed,
      warnings: result.warnings,
    });
  }, [importer.state, importer.data]);

  const importError =
    importer.data && !importer.data.ok ? importer.data.error : undefined;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Tambah produk"
        description="Daftarkan SKU baru untuk mulai dipantau."
      />

      <ImportFromUrlCard
        fetcher={importer}
        isImporting={isImporting}
        error={importError}
        meta={importMeta}
      />

      <Form method="post">
        <Card>
          <CardHeader title="Detail produk" />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {formError && (
              <div className="md:col-span-2 rounded-md border border-[var(--color-danger)] bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)]">
                {formError}
              </div>
            )}
            <Field
              label="Nama produk"
              htmlFor="name"
              required
              error={fieldError("name")}
            >
              <Input
                id="name"
                name="name"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                placeholder="Adata Legend 800 1TB"
                required
              />
            </Field>
            <Field label="SKU" htmlFor="sku" required error={fieldError("sku")}>
              <Input
                id="sku"
                name="sku"
                value={form.sku}
                onChange={(e) => set("sku", e.target.value)}
                placeholder="ADT-LGD800-1T"
                required
              />
            </Field>
            <Field
              label="Brand"
              htmlFor="brandId"
              required
              error={fieldError("brandId")}
              hint={
                importMeta?.brandName && !form.brandId
                  ? `Marketplace bilang brand: "${importMeta.brandName}" — tambahkan di seed kalau belum ada`
                  : undefined
              }
            >
              <Select
                id="brandId"
                name="brandId"
                required
                value={form.brandId}
                onChange={(e) => set("brandId", e.target.value)}
              >
                <option value="">-- pilih --</option>
                {loaderData.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Kategori"
              htmlFor="categoryId"
              required
              error={fieldError("categoryId")}
              hint={
                importMeta?.categoryName && !form.categoryId
                  ? `Hint dari marketplace: "${importMeta.categoryName}"`
                  : undefined
              }
            >
              <Select
                id="categoryId"
                name="categoryId"
                required
                value={form.categoryId}
                onChange={(e) => set("categoryId", e.target.value)}
              >
                <option value="">-- pilih --</option>
                {loaderData.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Variant"
              htmlFor="variant"
              hint="Opsional, mis. 1TB / 2TB"
              error={fieldError("variant")}
            >
              <Input
                id="variant"
                name="variant"
                value={form.variant}
                onChange={(e) => set("variant", e.target.value)}
                placeholder="1TB"
              />
            </Field>
            <Field
              label="Keywords"
              htmlFor="keywords"
              hint="Pisahkan dengan koma. Untuk filter judul listing."
              error={fieldError("keywords")}
            >
              <Input
                id="keywords"
                name="keywords"
                value={form.keywords}
                onChange={(e) => set("keywords", e.target.value)}
                placeholder="Adata, Legend 800, NVMe"
              />
            </Field>
            <Field
              label="Harga referensi (IDR)"
              htmlFor="referencePrice"
              error={fieldError("referencePrice")}
            >
              <Input
                id="referencePrice"
                name="referencePrice"
                type="number"
                min="0"
                value={form.referencePrice}
                onChange={(e) => set("referencePrice", e.target.value)}
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Min wajar"
                htmlFor="minPrice"
                hint="Filter listing tipu-tipu (terlalu murah)"
                error={fieldError("minPrice")}
              >
                <Input
                  id="minPrice"
                  name="minPrice"
                  type="number"
                  min="0"
                  value={form.minPrice}
                  onChange={(e) => set("minPrice", e.target.value)}
                />
              </Field>
              <Field
                label="Max wajar"
                htmlFor="maxPrice"
                hint="Filter listing keliru (terlalu mahal)"
                error={fieldError("maxPrice")}
              >
                <Input
                  id="maxPrice"
                  name="maxPrice"
                  type="number"
                  min="0"
                  value={form.maxPrice}
                  onChange={(e) => set("maxPrice", e.target.value)}
                />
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

function ImportFromUrlCard({
  fetcher,
  isImporting,
  error,
  meta,
}: {
  fetcher: ReturnType<typeof useFetcher<ImportResponse>>;
  isImporting: boolean;
  error?: string;
  meta: {
    brandName?: string | null;
    categoryName?: string | null;
    imageUrl?: string | null;
    storeName?: string | null;
    marketplace?: string;
    strategyUsed?: "direct" | "zenrows";
    warnings?: string[];
  } | null;
}) {
  return (
    <Card>
      <CardHeader
        title="Import dari URL marketplace"
        description="Tempel URL halaman produk Tokopedia, kita coba isi otomatis."
      />
      <CardBody>
        <fetcher.Form method="post" action="/products/import" className="flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1">
            <Input
              name="url"
              type="url"
              placeholder="https://www.tokopedia.com/{toko}/{produk}"
              required
              disabled={isImporting}
            />
            {error && (
              <p className="mt-1 text-xs text-[var(--color-danger)]">{error}</p>
            )}
            {!error && meta?.warnings && meta.warnings.length > 0 && (
              <p className="mt-1 text-xs text-[var(--color-text-faint)]">
                {meta.warnings.join(" · ")}
              </p>
            )}
          </div>
          <Button type="submit" disabled={isImporting} className="sm:w-32">
            {isImporting ? "Mengambil…" : "Tarik data"}
          </Button>
        </fetcher.Form>

        {meta && (meta.imageUrl || meta.storeName || meta.marketplace) && (
          <div className="mt-4 flex items-center gap-3 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-3">
            {meta.imageUrl && (
              <img
                src={meta.imageUrl}
                alt=""
                className="h-14 w-14 rounded-md object-cover"
                referrerPolicy="no-referrer"
              />
            )}
            <div className="min-w-0 flex-1 text-xs text-[var(--color-text-muted)]">
              <div className="font-medium text-[var(--color-text)]">
                {meta.storeName ?? "Toko tidak terdeteksi"}
              </div>
              <div>
                {meta.marketplace ? `${meta.marketplace} · ` : ""}
                fetched via <span className="font-mono">{meta.strategyUsed}</span>
              </div>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
