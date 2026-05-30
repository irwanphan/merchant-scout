import { NavLink, useLocation } from "react-router";
import {
  LayoutDashboard,
  Package,
  Store,
  Target,
  ListChecks,
  ShoppingBag,
  FileBarChart2,
  Settings,
  LogOut,
} from "lucide-react";
import { cn } from "~/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV: NavItem[] = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/products", label: "Products", icon: Package },
  { to: "/stores", label: "Stores", icon: Store },
  { to: "/targets", label: "Scrape Targets", icon: Target },
  { to: "/jobs", label: "Jobs", icon: ListChecks },
  { to: "/listings", label: "Listings", icon: ShoppingBag },
  { to: "/reports", label: "Reports", icon: FileBarChart2 },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function Sidebar({ userEmail }: { userEmail?: string }) {
  const location = useLocation();
  return (
    <aside className="flex h-screen w-60 shrink-0 flex-col border-r border-[var(--color-border)] bg-[var(--color-surface)]">
      <div className="flex h-14 items-center gap-2 border-b border-[var(--color-border)] px-5">
        <div className="grid h-8 w-8 place-items-center rounded-md bg-[var(--color-brand)] text-sm font-bold text-white">
          MS
        </div>
        <div>
          <div className="text-sm font-semibold tracking-tight">Merchant Scout</div>
          <div className="text-[10px] uppercase tracking-wider text-[var(--color-text-faint)]">
            Price Intelligence
          </div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto p-3">
        {NAV.map((item) => {
          const isActive =
            item.to === "/"
              ? location.pathname === "/"
              : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={cn(
                "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors",
                isActive
                  ? "bg-[var(--color-brand-soft)] font-medium text-[var(--color-brand)]"
                  : "text-[var(--color-text-muted)] hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]"
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          );
        })}
      </nav>
      <div className="border-t border-[var(--color-border)] p-3">
        <div className="mb-2 px-2 text-xs text-[var(--color-text-muted)]">
          {userEmail ?? "Not signed in"}
        </div>
        <form action="/logout" method="post">
          <button
            type="submit"
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-[var(--color-text-muted)] transition-colors hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text)]"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
