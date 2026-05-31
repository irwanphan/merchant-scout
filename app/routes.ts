import { type RouteConfig, route, layout, index } from "@react-router/dev/routes";

export default [
  route("login", "routes/login.tsx"),
  route("logout", "routes/logout.tsx"),
  layout("routes/_app/layout.tsx", [
    index("routes/_app/dashboard.tsx"),
    route("products", "routes/_app/products/index.tsx"),
    route("products/new", "routes/_app/products/new.tsx"),
    route("products/import", "routes/_app/products/import.tsx"),
    route("products/:id", "routes/_app/products/detail.tsx"),
    route("products/:id/edit", "routes/_app/products/edit.tsx"),
    route("stores", "routes/_app/stores/index.tsx"),
    route("stores/new", "routes/_app/stores/new.tsx"),
    route("stores/import", "routes/_app/stores/import.tsx"),
    route("stores/:id/edit", "routes/_app/stores/edit.tsx"),
    route("targets", "routes/_app/targets/index.tsx"),
    route("targets/new", "routes/_app/targets/new.tsx"),
    route("jobs", "routes/_app/jobs/index.tsx"),
    route("jobs/run/:targetId", "routes/_app/jobs/run.tsx"),
    route("listings", "routes/_app/listings/index.tsx"),
    route("reports", "routes/_app/reports/index.tsx"),
    route("reports/generate", "routes/_app/reports/generate.tsx"),
    route("reports/download/:id", "routes/_app/reports/download.tsx"),
    route("settings", "routes/_app/settings/index.tsx"),
  ]),
] satisfies RouteConfig;
