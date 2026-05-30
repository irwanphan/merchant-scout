import { Form, Link, redirect, useNavigation } from "react-router";
import { z } from "zod";
import type { Route } from "./+types/new";
import { db } from "~/lib/db";
import { marketplaces, stores } from "~/lib/db/schema";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { Field, Input, Select } from "~/components/ui/input";
import { Button } from "~/components/ui/button";
import { STORE_TIERS, STORE_TIER_LABELS } from "~/lib/constants";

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

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { errors: parsed.error.flatten().fieldErrors };
  const data = parsed.data;
  await db.insert(stores).values({
    marketplaceId: data.marketplaceId,
    externalId: data.externalId,
    slug: data.slug || null,
    name: data.name,
    url: data.url || null,
    tier: data.tier,
    note: data.note || null,
  });
  throw redirect("/stores");
}

export default function NewStore({ loaderData }: Route.ComponentProps) {
  const nav = useNavigation();
  const isSubmitting = nav.state === "submitting";

  return (
    <div>
      <PageHeader title="Tambah store" description="Whitelist toko untuk targeted scraping." />
      <Form method="post">
        <Card>
          <CardHeader title="Detail store" />
          <CardBody className="grid grid-cols-1 gap-4 md:grid-cols-2">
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
            <Field label="Tier" htmlFor="tier" required>
              <Select id="tier" name="tier" required defaultValue="regular">
                {STORE_TIERS.map((t) => (
                  <option key={t} value={t}>
                    {STORE_TIER_LABELS[t]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Nama toko" htmlFor="name" required>
              <Input id="name" name="name" required placeholder="Adata Official Store" />
            </Field>
            <Field label="External ID" htmlFor="externalId" required hint="ID toko di marketplace (mis. shopid Shopee, merchantCode Blibli)">
              <Input id="externalId" name="externalId" required />
            </Field>
            <Field label="Slug" htmlFor="slug" hint="Untuk Tokopedia/Lazada — bagian URL toko">
              <Input id="slug" name="slug" placeholder="adata-official" />
            </Field>
            <Field label="URL toko" htmlFor="url">
              <Input id="url" name="url" type="url" placeholder="https://..." />
            </Field>
            <div className="md:col-span-2">
              <Field label="Catatan" htmlFor="note">
                <Input id="note" name="note" placeholder="Opsional" />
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
