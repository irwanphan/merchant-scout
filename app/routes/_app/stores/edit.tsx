import { useState } from "react";
import { eq } from "drizzle-orm";
import { Form, redirect, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/edit";
import { db } from "~/lib/db";
import { stores } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { STORE_TIERS } from "~/lib/constants";
import {
  StoreFormFields,
  storeToFormState,
  type StoreFieldErrors,
  type StoreFormState,
} from "~/components/forms/store-form";

type ActionResult = { errors: StoreFieldErrors; formError?: string };

export async function loader({ params }: Route.LoaderArgs) {
  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Response("Invalid id", { status: 400 });
  }

  const [store, marketplaces] = await Promise.all([
    db.query.stores.findFirst({ where: eq(stores.id, id) }),
    db.query.marketplaces.findMany({ orderBy: (t, { asc }) => [asc(t.name)] }),
  ]);
  if (!store) throw new Response("Not found", { status: 404 });

  return { store, marketplaces };
}

const schema = z.object({
  externalId: z.string().min(1).max(255),
  slug: z.string().max(255).optional().nullable(),
  name: z.string().min(1).max(255),
  url: z.string().url().optional().or(z.literal("")).nullable(),
  tier: z.enum(STORE_TIERS),
  note: z.string().optional().nullable(),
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
    return { errors: parsed.error.flatten().fieldErrors as StoreFieldErrors };
  }
  const data = parsed.data;
  try {
    const updated = await db
      .update(stores)
      .set({
        externalId: data.externalId,
        slug: data.slug || null,
        name: data.name,
        url: data.url || null,
        tier: data.tier,
        note: data.note || null,
        isActive: data.isActive,
      })
      .where(eq(stores.id, id))
      .returning({ id: stores.id });

    if (updated.length === 0) {
      return { errors: {}, formError: "Store tidak ditemukan saat update." };
    }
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

export default function EditStore({ loaderData, actionData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isSubmitting = nav.state === "submitting";

  const [form, setForm] = useState<StoreFormState>(() =>
    storeToFormState(loaderData.store)
  );

  const onChange = <K extends keyof StoreFormState>(key: K, value: StoreFormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <div className="space-y-4">
      <PageHeader
        title={`Edit store: ${loaderData.store.name}`}
        description={`External ID: ${loaderData.store.externalId}`}
      />

      <Form method="post">
        <StoreFormFields
          value={form}
          onChange={onChange}
          marketplaces={loaderData.marketplaces}
          errors={actionData?.errors}
          formError={actionData?.formError}
          disableMarketplace
          showActive
          submitLabel="Simpan perubahan"
          isSubmitting={isSubmitting}
          cancelHref="/stores"
        />
      </Form>
    </div>
  );
}
