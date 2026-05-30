import { Form, redirect, useActionData, useNavigation, useSearchParams } from "react-router";
import type { Route } from "./+types/login";
import { Button } from "~/components/ui/button";
import { Field, Input } from "~/components/ui/input";
import { Card, CardBody, CardFooter, CardHeader } from "~/components/ui/card";
import { createSession, getUser, login } from "~/lib/services/auth.service";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  if (user) throw redirect("/");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const next = String(form.get("next") ?? "/") || "/";

  if (!email || !password) {
    return { error: "Email dan password wajib diisi." };
  }

  const user = await login(email, password);
  if (!user) return { error: "Email atau password salah." };

  return createSession(user.id, next);
}

export default function LoginPage() {
  const actionData = useActionData<typeof action>();
  const navigation = useNavigation();
  const [params] = useSearchParams();
  const next = params.get("next") ?? "/";
  const isSubmitting = navigation.state === "submitting";

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-bg)] p-6">
      <Card className="w-full max-w-md">
        <CardHeader
          title="Sign in"
          description="Masuk ke Merchant Scout untuk memulai monitoring."
        />
        <Form method="post">
          <CardBody className="space-y-4">
            <input type="hidden" name="next" value={next} />
            <Field label="Email" htmlFor="email" required>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="username"
                placeholder="admin@merchant.local"
                required
              />
            </Field>
            <Field label="Password" htmlFor="password" required>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
              />
            </Field>
            {actionData?.error && (
              <div className="rounded-md bg-[var(--color-danger-soft)] px-3 py-2 text-sm text-[var(--color-danger)]">
                {actionData.error}
              </div>
            )}
          </CardBody>
          <CardFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Signing in…" : "Sign in"}
            </Button>
          </CardFooter>
        </Form>
      </Card>
    </div>
  );
}
