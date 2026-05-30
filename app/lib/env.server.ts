import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(16),
  APP_URL: z.string().url().default("http://localhost:5173"),
  ZENROWS_API_KEY: z.string().optional().default(""),
  ZENROWS_BASE_URL: z.string().url().default("https://api.zenrows.com/v1/"),
  SCRAPER_USER_AGENT: z.string().default(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  ),
  SCRAPER_STRATEGY: z.enum(["tiered", "direct", "zenrows"]).default("tiered"),
  SCRAPER_CONCURRENCY: z.coerce.number().int().positive().default(2),
  SCRAPER_REQUEST_DELAY_MS: z.coerce.number().int().nonnegative().default(1500),
  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().optional().default("Merchant Scout <noreply@example.com>"),
  WEEKLY_SCRAPE_CRON: z.string().default("0 2 * * 1"),
  WEEKLY_REPORT_CRON: z.string().default("0 6 * * 1"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | null = null;

export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment configuration", parsed.error.flatten().fieldErrors);
    throw new Error("Invalid environment configuration. Cek .env file.");
  }
  cached = parsed.data;
  return cached;
}
