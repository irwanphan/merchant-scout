import type { Route } from "./+types/index";
import { PageHeader } from "~/components/layout/page-header";
import { Card, CardBody, CardHeader } from "~/components/ui/card";
import { getEnv } from "~/lib/env.server";

export async function loader(_args: Route.LoaderArgs) {
  const env = getEnv();
  return {
    config: {
      strategy: env.SCRAPER_STRATEGY,
      concurrency: env.SCRAPER_CONCURRENCY,
      delay: env.SCRAPER_REQUEST_DELAY_MS,
      hasZenrows: Boolean(env.ZENROWS_API_KEY),
      hasSmtp: Boolean(env.SMTP_HOST && env.SMTP_USER),
      weeklyScrapeCron: env.WEEKLY_SCRAPE_CRON,
      weeklyReportCron: env.WEEKLY_REPORT_CRON,
    },
  };
}

export default function SettingsPage({ loaderData }: Route.ComponentProps) {
  const { config } = loaderData;
  return (
    <div>
      <PageHeader
        title="Settings"
        description="Konfigurasi runtime. Edit nilai-nilai ini lewat .env file."
      />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Scraping" />
          <CardBody className="space-y-2 text-sm">
            <Row label="Strategy" value={config.strategy} />
            <Row label="Concurrency" value={String(config.concurrency)} />
            <Row label="Request delay" value={`${config.delay} ms`} />
            <Row label="ZenRows API key" value={config.hasZenrows ? "Tersedia" : "Belum di-set"} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Schedule & email" />
          <CardBody className="space-y-2 text-sm">
            <Row label="Weekly scrape cron" value={config.weeklyScrapeCron} />
            <Row label="Weekly report cron" value={config.weeklyReportCron} />
            <Row label="SMTP" value={config.hasSmtp ? "Tersedia" : "Belum di-set"} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--color-border)] py-2 last:border-b-0">
      <span className="text-[var(--color-text-muted)]">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
