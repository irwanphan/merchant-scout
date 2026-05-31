import { Link } from "react-router";
import type { Marketplace, Store } from "~/lib/db/schema";
import { STORE_TIERS, STORE_TIER_LABELS } from "~/lib/constants";
import type { StoreTier } from "~/lib/constants";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Button } from "~/components/ui/button";
import { Checkbox, Field, Input, Select } from "~/components/ui/input";

/**
 * Presentational fields untuk form Store (Add / Edit).
 *
 * SOLID:
 *  - SRP: hanya markup. Parent (route) yang punya state + action + zod
 *    schema + redirect.
 *  - OCP: `disableMarketplace`, `submitLabel`, `cancelHref`, `showActive`
 *    di-set parent untuk membedakan flow Add vs Edit.
 */
export interface StoreFormState {
  marketplaceId: string;
  externalId: string;
  slug: string;
  name: string;
  url: string;
  tier: StoreTier;
  note: string;
  isActive: boolean;
}

export const emptyStoreForm: StoreFormState = {
  marketplaceId: "",
  externalId: "",
  slug: "",
  name: "",
  url: "",
  tier: "regular",
  note: "",
  isActive: true,
};

export type StoreFieldErrors = Partial<Record<keyof StoreFormState, string[]>>;

export function storeToFormState(s: Store): StoreFormState {
  return {
    marketplaceId: String(s.marketplaceId),
    externalId: s.externalId,
    slug: s.slug ?? "",
    name: s.name,
    url: s.url ?? "",
    tier: s.tier,
    note: s.note ?? "",
    isActive: s.isActive,
  };
}

export interface StoreFormFieldsProps {
  value: StoreFormState;
  onChange: <K extends keyof StoreFormState>(key: K, value: StoreFormState[K]) => void;
  marketplaces: Pick<Marketplace, "id" | "name">[];
  errors?: StoreFieldErrors;
  formError?: string;
  /** Lock marketplace dropdown saat edit (tidak boleh pindah marketplace). */
  disableMarketplace?: boolean;
  showActive?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  cancelHref?: string;
  isSubmitting?: boolean;
}

export function StoreFormFields({
  value,
  onChange,
  marketplaces,
  errors = {},
  formError,
  disableMarketplace = false,
  showActive = false,
  submitLabel = "Simpan",
  submittingLabel = "Menyimpan…",
  cancelHref = "/stores",
  isSubmitting = false,
}: StoreFormFieldsProps) {
  const fieldError = (key: keyof StoreFormState): string | undefined =>
    errors[key]?.[0];

  return (
    <Card>
      <CardHeader title="Detail store" />
      <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {formError && (
          <div className="md:col-span-2 rounded-md border border-[var(--color-danger)] bg-red-50 px-3 py-2 text-sm text-[var(--color-danger)]">
            {formError}
          </div>
        )}
        <Field
          label="Marketplace"
          htmlFor="marketplaceId"
          required
          error={fieldError("marketplaceId")}
          hint={disableMarketplace ? "Marketplace tidak bisa diubah setelah disimpan." : undefined}
        >
          <Select
            id="marketplaceId"
            name="marketplaceId"
            required
            disabled={disableMarketplace}
            value={value.marketplaceId}
            onChange={(e) => onChange("marketplaceId", e.target.value)}
          >
            <option value="">-- pilih --</option>
            {marketplaces.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
          {/* Saat disabled, browser tidak submit value. Kirim via hidden input. */}
          {disableMarketplace && (
            <input type="hidden" name="marketplaceId" value={value.marketplaceId} />
          )}
        </Field>
        <Field label="Tier" htmlFor="tier" required error={fieldError("tier")}>
          <Select
            id="tier"
            name="tier"
            required
            value={value.tier}
            onChange={(e) => onChange("tier", e.target.value as StoreTier)}
          >
            {STORE_TIERS.map((t) => (
              <option key={t} value={t}>
                {STORE_TIER_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nama toko" htmlFor="name" required error={fieldError("name")}>
          <Input
            id="name"
            name="name"
            required
            placeholder="Adata Official Store"
            value={value.name}
            onChange={(e) => onChange("name", e.target.value)}
          />
        </Field>
        <Field
          label="External ID"
          htmlFor="externalId"
          required
          hint="ID toko di marketplace (mis. shopid Shopee, merchantCode Blibli). Tokopedia: pakai slug bila ID numerik tidak ada."
          error={fieldError("externalId")}
        >
          <Input
            id="externalId"
            name="externalId"
            required
            value={value.externalId}
            onChange={(e) => onChange("externalId", e.target.value)}
          />
        </Field>
        <Field
          label="Slug"
          htmlFor="slug"
          hint="Untuk Tokopedia/Lazada — bagian URL toko"
          error={fieldError("slug")}
        >
          <Input
            id="slug"
            name="slug"
            placeholder="adata-official"
            value={value.slug}
            onChange={(e) => onChange("slug", e.target.value)}
          />
        </Field>
        <Field label="URL toko" htmlFor="url" error={fieldError("url")}>
          <Input
            id="url"
            name="url"
            type="url"
            placeholder="https://..."
            value={value.url}
            onChange={(e) => onChange("url", e.target.value)}
          />
        </Field>
        <div className="md:col-span-2">
          <Field label="Catatan" htmlFor="note" error={fieldError("note")}>
            <Input
              id="note"
              name="note"
              placeholder="Opsional"
              value={value.note}
              onChange={(e) => onChange("note", e.target.value)}
            />
          </Field>
        </div>

        {showActive && (
          <div className="md:col-span-2">
            <label
              htmlFor="isActive"
              className="inline-flex items-center gap-2 text-sm text-[var(--color-text)]"
            >
              <input type="hidden" name="isActive" value="false" />
              <Checkbox
                id="isActive"
                name="isActive"
                value="true"
                checked={value.isActive}
                onChange={(e) => onChange("isActive", e.target.checked)}
              />
              <span>Aktif (store ikut diperhitungkan untuk scrape & report)</span>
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
