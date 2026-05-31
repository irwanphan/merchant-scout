import { useEffect, useState } from "react";
import { Form, Link, redirect, useFetcher, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { stores } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { STORE_TIERS, STORE_TIER_LABELS } from "~/lib/constants";
import type { StoreImportResponse } from "./import";

type FieldErrors = Partial<Record<keyof FormState, string[]>>;
type ActionResult = { errors: FieldErrors; formError?: string };

export async function loader(_args: Route.LoaderArgs) {
  const list = await db.query.marketplaces.findMany({
    orderBy: (t, { asc }) => [asc(t.name)],
  });
  return { marketplaces: list };
}

const schema = z.object({
  marketplaceId: z.coerce.number().int().positive(),
  externalId: z.string().min(1).max(255),
  slug: z.string().max(255).optional().nullable(),
  name: z.string().min(1).max(255),
  url: z.string().url().optional().or(z.literal("")).nullable(),
  tier: z.enum(STORE_TIERS),
  note: z.string().optional().nullable(),
});

export async function action({ request }: Route.ActionArgs): Promise<ActionResult> {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { errors: parsed.error.flatten().fieldErrors as FieldErrors };
  }
  const data = parsed.data;
  try {
    await db.insert(stores).values({
      marketplaceId: data.marketplaceId,
      externalId: data.externalId,
      slug: data.slug || null,
      name: data.name,
      url: data.url || null,
      tier: data.tier,
      note: data.note || null,
    });
  } catch (err) {
    if (isUniqueViolation(err, "stores_marketplace_external_unique")) {
      return {
        errors: {
          externalId: ["External ID sudah dipakai untuk marketplace ini."],
        },
      };
    }
    return {
      errors: {},
      formError: err instanceof Error ? err.message : "Gagal menyimpan store",
    };
  }
  throw redirect("/stores");
}

function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const cause = (err as { cause?: { code?: string; constraint_name?: string } })?.cause;
  if (!cause || cause.code !== "23505") return false;
  return constraint ? cause.constraint_name === constraint : true;
}

interface FormState {
  marketplaceId: string;
  externalId: string;
  slug: string;
  name: string;
  url: string;
  tier: (typeof STORE_TIERS)[number];
  note: string;
}

const emptyForm: FormState = {
  marketplaceId: "",
  externalId: "",
  slug: "",
  name: "",
  url: "",
  tier: "regular",
  note: "",
};

export default function NewStore({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const importer = useFetcher<StoreImportResponse>();
  const isSubmitting = nav.state === "submitting";
  const isImporting = importer.state !== "idle";
  const errors = actionData?.errors ?? {};
  const formError = actionData?.formError;
  const fieldError = (key: keyof FormState): string | undefined => errors[key]?.[0];

  const [form, setForm] = useState<FormState>(emptyForm);
  const [importMeta, setImportMeta] = useState<{
    imageUrl?: string | null;
    location?: string | null;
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
      marketplaceId: d.marketplaceId != null ? String(d.marketplaceId) : prev.marketplaceId,
      externalId: d.externalId ?? prev.externalId,
      slug: d.slug ?? prev.slug,
      name: d.name ?? prev.name,
      url: d.url || prev.url,
      tier: d.tier,
    }));
    setImportMeta({
      imageUrl: d.imageUrl,
      location: d.location,
      marketplace: d.marketplaceCode,
      strategyUsed: d.strategyUsed,
      warnings: result.warnings,
    });
  }, [importer.state, importer.data]);

  const importError = importer.data && !importer.data.ok ? importer.data.error : undefined;

  return (
    <div className="space-y-4">
      <PageHeader title="Tambah store" description="Whitelist toko untuk targeted scraping." />

      <ImportFromUrlCard
        fetcher={importer}
        isImporting={isImporting}
        error={importError}
        meta={importMeta}
      />

      <Form method="post">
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
            >
              <Select
                id="marketplaceId"
                name="marketplaceId"
                required
                value={form.marketplaceId}
                onChange={(e) => set("marketplaceId", e.target.value)}
              >
                <option value="">-- pilih --</option>
                {loaderData.marketplaces.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Tier" htmlFor="tier" required error={fieldError("tier")}>
              <Select
                id="tier"
                name="tier"
                required
                value={form.tier}
                onChange={(e) => set("tier", e.target.value as FormState["tier"])}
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
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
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
                value={form.externalId}
                onChange={(e) => set("externalId", e.target.value)}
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
                value={form.slug}
                onChange={(e) => set("slug", e.target.value)}
              />
            </Field>
            <Field label="URL toko" htmlFor="url" error={fieldError("url")}>
              <Input
                id="url"
                name="url"
                type="url"
                placeholder="https://..."
                value={form.url}
                onChange={(e) => set("url", e.target.value)}
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="Catatan" htmlFor="note" error={fieldError("note")}>
                <Input
                  id="note"
                  name="note"
                  placeholder="Opsional"
                  value={form.note}
                  onChange={(e) => set("note", e.target.value)}
                />
              </Field>
            </div>
          </CardBody>
          <CardFooter>
            <Link to="/stores">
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
  fetcher: ReturnType<typeof useFetcher<StoreImportResponse>>;
  isImporting: boolean;
  error?: string;
  meta: {
    imageUrl?: string | null;
    location?: string | null;
    marketplace?: string;
    strategyUsed?: "direct" | "zenrows";
    warnings?: string[];
  } | null;
}) {
  return (
    <Card>
      <CardHeader
        title="Import dari URL toko"
        description="Tempel URL halaman toko Tokopedia (mis. https://www.tokopedia.com/adata-official)."
      />
      <CardBody>
        <fetcher.Form
          method="post"
          action="/stores/import"
          className="flex flex-col gap-3 sm:flex-row sm:items-start"
        >
          <div className="flex-1">
            <Input
              name="url"
              type="url"
              placeholder="https://www.tokopedia.com/{slug}"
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

        {meta && (meta.imageUrl || meta.location || meta.marketplace) && (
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
              {meta.location && (
                <div className="font-medium text-[var(--color-text)]">{meta.location}</div>
              )}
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
