import { useEffect, useState } from "react";
import { Form, redirect, useFetcher, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { stores } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { STORE_TIERS } from "~/lib/constants";
import {
  StoreFormFields,
  emptyStoreForm,
  type StoreFieldErrors,
  type StoreFormState,
} from "~/components/forms/store-form";
import type { StoreImportResponse } from "./import";

type ActionResult = { errors: StoreFieldErrors; formError?: string };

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
    return { errors: parsed.error.flatten().fieldErrors as StoreFieldErrors };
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

export default function NewStore({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const importer = useFetcher<StoreImportResponse>();
  const isSubmitting = nav.state === "submitting";
  const isImporting = importer.state !== "idle";

  const [form, setForm] = useState<StoreFormState>(emptyStoreForm);
  const [importMeta, setImportMeta] = useState<{
    imageUrl?: string | null;
    location?: string | null;
    marketplace?: string;
    strategyUsed?: "direct" | "zenrows";
    warnings?: string[];
  } | null>(null);

  const onChange = <K extends keyof StoreFormState>(key: K, value: StoreFormState[K]) =>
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
        <StoreFormFields
          value={form}
          onChange={onChange}
          marketplaces={loaderData.marketplaces}
          errors={actionData?.errors}
          formError={actionData?.formError}
          isSubmitting={isSubmitting}
          cancelHref="/stores"
        />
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
