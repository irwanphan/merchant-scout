import { Outlet, redirect } from "react-router";
import type { Route } from "./+types/layout";
import { getUser } from "~/lib/services/auth.service";
import { Sidebar } from "~/components/layout/sidebar";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  if (!user) {
    const url = new URL(request.url);
    throw redirect(`/login?next=${encodeURIComponent(url.pathname + url.search)}`);
  }
  return { user: { id: user.id, email: user.email, name: user.name, role: user.role } };
}

export default function AppLayout({ loaderData }: Route.ComponentProps) {
  return (
    <div className="flex min-h-screen">
      <Sidebar userEmail={loaderData.user.email} />
      <main className="flex-1 overflow-x-hidden">
        <div className="mx-auto max-w-7xl px-6 py-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
