import { Link } from "react-router";
import type { Brand, Product, ProductCategory } from "~/lib/db/schema";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { Checkbox, Field, Input, Select } from "~/components/ui/input";

/**
 * Presentational fields untuk form Product (Add / Edit).
 *
 * SOLID:
 *  - SRP: hanya mengurus markup + interaksi field. Validasi, persistence,
 *    dan auto-fill dari URL importer di-handle parent route.
 *  - OCP: parent boleh mensubstitusi `cancelHref`, `submitLabel`, dan
 *    hint per-field tanpa merubah komponen ini.
 *  - DIP: tidak meng-import drizzle/db; cukup type `Brand` & `ProductCategory`.
 */
export interface ProductFormState {
  name: string;
  sku: string;
  variant: string;
  brandId: string;
  categoryId: string;
  keywords: string;
  referencePrice: string;
  minPrice: string;
  maxPrice: string;
  isActive: boolean;
}

export const emptyProductForm: ProductFormState = {
  name: "",
  sku: "",
  variant: "",
  brandId: "",
  categoryId: "",
  keywords: "",
  referencePrice: "",
  minPrice: "",
  maxPrice: "",
  isActive: true,
};

export type ProductFieldErrors = Partial<Record<keyof ProductFormState, string[]>>;

export function productToFormState(p: Product): ProductFormState {
  return {
    name: p.name,
    sku: p.sku,
    variant: p.variant ?? "",
    brandId: String(p.brandId),
    categoryId: String(p.categoryId),
    keywords: Array.isArray(p.keywords) ? p.keywords.join(", ") : "",
    referencePrice: p.referencePrice != null ? String(p.referencePrice) : "",
    minPrice: p.minPrice != null ? String(p.minPrice) : "",
    maxPrice: p.maxPrice != null ? String(p.maxPrice) : "",
    isActive: p.isActive,
  };
}

export interface ProductFormFieldsProps {
  value: ProductFormState;
  onChange: <K extends keyof ProductFormState>(key: K, value: ProductFormState[K]) => void;
  brands: Pick<Brand, "id" | "name">[];
  categories: Pick<ProductCategory, "id" | "name">[];
  errors?: ProductFieldErrors;
  formError?: string;
  brandHint?: string;
  categoryHint?: string;
  showActive?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  cancelHref?: string;
  isSubmitting?: boolean;
}

export function ProductFormFields({
  value,
  onChange,
  brands,
  categories,
  errors = {},
  formError,
  brandHint,
  categoryHint,
  showActive = false,
  submitLabel = "Simpan",
  submittingLabel = "Menyimpan…",
  cancelHref = "/products",
  isSubmitting = false,
}: ProductFormFieldsProps) {
  const fieldError = (key: keyof ProductFormState): string | undefined =>
    errors[key]?.[0];

  return (
    <Card>
      <CardHeader title="Detail produk" />
      <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {formError && (
          <div className="md:col-span-2 rounded-md border border-[var(--color-danger)] bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)]">
            {formError}
          </div>
        )}
        <Field label="Nama produk" htmlFor="name" required error={fieldError("name")}>
          <Input
            id="name"
            name="name"
            value={value.name}
            onChange={(e) => onChange("name", e.target.value)}
            placeholder="Adata Legend 800 1TB"
            required
          />
        </Field>
        <Field label="SKU" htmlFor="sku" required error={fieldError("sku")}>
          <Input
            id="sku"
            name="sku"
            value={value.sku}
            onChange={(e) => onChange("sku", e.target.value)}
            placeholder="ADT-LGD800-1T"
            required
          />
        </Field>
        <Field
          label="Brand"
          htmlFor="brandId"
          required
          error={fieldError("brandId")}
          hint={brandHint}
        >
          <Select
            id="brandId"
            name="brandId"
            required
            value={value.brandId}
            onChange={(e) => onChange("brandId", e.target.value)}
          >
            <option value="">-- pilih --</option>
            {brands.map((b) => (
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
          hint={categoryHint}
        >
          <Select
            id="categoryId"
            name="categoryId"
            required
            value={value.categoryId}
            onChange={(e) => onChange("categoryId", e.target.value)}
          >
            <option value="">-- pilih --</option>
            {categories.map((c) => (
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
            value={value.variant}
            onChange={(e) => onChange("variant", e.target.value)}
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
            value={value.keywords}
            onChange={(e) => onChange("keywords", e.target.value)}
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
            value={value.referencePrice}
            onChange={(e) => onChange("referencePrice", e.target.value)}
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
              value={value.minPrice}
              onChange={(e) => onChange("minPrice", e.target.value)}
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
              value={value.maxPrice}
              onChange={(e) => onChange("maxPrice", e.target.value)}
            />
          </Field>
        </div>

        {showActive && (
          <div className="md:col-span-2">
            <label
              htmlFor="isActive"
              className="inline-flex items-center gap-2 text-sm text-[var(--color-text)]"
            >
              {/* Sentinel + checkbox: kalau checkbox unchecked, hanya hidden
                  yang ter-submit → action menerima 'false'. */}
              <input type="hidden" name="isActive" value="false" />
              <Checkbox
                id="isActive"
                name="isActive"
                value="true"
                checked={value.isActive}
                onChange={(e) => onChange("isActive", e.target.checked)}
              />
              <span>Aktif (produk dipantau oleh scrape jobs)</span>
            </label>
          </div>
        )}
      </CardBody>
      <CardFooter>
        <Link to={cancelHref}>
          <Button variant="secondary" type="button">
            Batal
          </Button>
        </Link>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? submittingLabel : submitLabel}
        </Button>
      </CardFooter>
    </Card>
  );
}
