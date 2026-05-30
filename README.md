# Merchant Scout

Marketplace price intelligence platform — distributor-grade scraping, anomaly filtering, dan automated weekly reporting untuk e-commerce Indonesia (Tokopedia, Shopee, Blibli, Lazada, TikTok).

Dibangun spesifik untuk use case distributor brand komputer/komponen yang perlu memantau harga dealer mereka di marketplace dan membandingkannya dengan kompetitor.

## Stack

- **Framework**: React Router 7 (framework mode, ex-Remix) + TypeScript
- **UI**: Tailwind CSS v4 + komponen reusable (SOLID)
- **Database**: PostgreSQL via Drizzle ORM
- **Queue**: BullMQ + Redis
- **Scraping**: Tiered HTTP client (direct → ZenRows fallback) + per-marketplace adapter
- **Anomaly detection**: Composable rules (Price guard, IQR outlier, Title match, Stock check)
- **Reporting**: ExcelJS untuk laporan mingguan
- **Auth**: Cookie session + bcrypt

## Quick Start

### 1. Prasyarat

- Node.js 22+
- Docker (untuk Postgres + Redis lokal)
- (opsional) ZenRows API key untuk fallback anti-bot

### 2. Setup

```bash
cp .env.example .env
# edit .env, isi minimal: SESSION_SECRET (32+ chars), ZENROWS_API_KEY (kalau punya)

npm install
npm run infra:up         # start Postgres + Redis via docker compose
npm run db:push          # apply schema ke database
npm run db:seed          # seed brands, marketplaces, kategori, admin user
```

Default admin: `admin@merchant.local` / `admin12345` (ganti setelah login pertama).

### 3. Run

Buka 2 terminal:

```bash
# Terminal 1 — web
npm run dev

# Terminal 2 — worker (proses scraping dari queue)
npm run worker
```

Buka http://localhost:5173 dan login.

## Alur Kerja

1. **Settings** — verifikasi konfigurasi (ZenRows, SMTP, cron, dll)
2. **Products** — daftarkan SKU yang dipantau (set min/max price guard untuk filter anomali)
3. **Stores** — whitelist toko/dealer per marketplace (external ID + tier)
4. **Scrape Targets** — kombinasi (produk × marketplace × store × keyword) yang di-scrape
5. **Jobs → Run now** — trigger manual scrape per target
6. **Listings** — review hasil + filter anomali
7. **Reports** — Excel mingguan auto-generated

## Scheduling Otomatis

Dua skrip yang dijalankan via OS cron / Railway cron / GitHub Actions:

```bash
npm run schedule:scrape   # enqueue semua active targets (default Senin 02:00)
npm run schedule:report   # enqueue weekly report (default Senin 06:00)
```

Contoh crontab:

```cron
0 2 * * 1  cd /app && npm run schedule:scrape
0 6 * * 1  cd /app && npm run schedule:report
```

## Arsitektur Sistem

┌─────────────┐    ┌─────────────┐    ┌──────────────┐
│  Web App    │    │   Worker    │    │   Cron       │
│ (React      │    │  (BullMQ    │    │  (schedule.  │
│  Router 7)  │    │  consumer)  │    │   ts)        │
└──────┬──────┘    └──────┬──────┘    └──────┬───────┘
       │                  │                  │
       │ enqueue          │ consume          │ enqueue
       ▼                  ▼                  ▼
   ┌────────────────────────────────────────────┐
   │       Redis (BullMQ queues)                │
   │  • merchant-scout:scrape                   │
   │  • merchant-scout:report                   │
   └────────────────┬───────────────────────────┘
                    │
   ┌────────────────▼───────────────────────────┐
   │       PostgreSQL (Drizzle ORM)             │
   │  users, brands, products, marketplaces,    │
   │  stores, scrape_targets, scrape_jobs,      │
   │  listings, listing_snapshots, reports      │
   └────────────────────────────────────────────┘
                    ▲
                    │
   ┌────────────────┴───────────────────────────┐
   │  Scraping pipeline (worker side)           │
   │  HttpClient ─► Adapter ─► AnomalyRuleSet   │
   │  (tiered:        (Tokped,    (PriceGuard,  │
   │   direct ▸       Shopee,      IQR,         │
   │   ZenRows)       Blibli, …)   TitleMatch…) │
   └────────────────────────────────────────────┘

3 proses Node yang berjalan terpisah:

Web (npm run dev) — UI + loader/action React Router. Bisa nge-enqueue job tapi tidak melakukan scraping sendiri.
Worker (npm run worker) — konsumen BullMQ yang benar-benar memanggil HTTP, parse halaman, simpan ke DB.
Scheduler (npm run schedule:scrape / schedule:report) — script one-shot yang dipanggil cron OS untuk enqueue batch mingguan.
Plus 2 service infrastruktur via docker compose:

Postgres di localhost:5432 (sebagai source-of-truth data)
Redis di localhost:6379 (sebagai queue backend BullMQ)

## Arsitektur Folder

```
app/
  lib/
    db/                    # Drizzle schema + client
    queue/                 # BullMQ queues + workers factory
    scraping/
      adapters/            # Per-marketplace adapters (Tokopedia, Shopee, Blibli, Lazada, TikTok)
        base.ts            # Template Method base
        registry.ts        # Factory pattern
      anomaly/             # Pluggable anomaly rules
      http-client.ts       # Tiered fetch strategy (direct → ZenRows)
      types.ts             # Shared types
    services/              # Application services (scrape, insights, report, auth)
    constants.ts
    env.server.ts          # Type-safe env via zod
    utils/                 # Formatters (IDR, percent, etc.)
  components/
    ui/                    # Button, Card, Input, Badge — reusable atoms
    data-table/            # Generic table (Open/Closed via ColumnDef)
    layout/                # Sidebar, PageHeader
  routes/
    login.tsx, logout.tsx
    _app/                  # Authenticated layout group
      dashboard.tsx
      products/, stores/, targets/, jobs/, listings/, reports/, settings/
worker/
  index.ts                 # BullMQ worker entrypoint
scripts/
  seed.ts                  # Initial seed
  schedule.ts              # Cron entrypoint
drizzle/                   # Generated migrations
```

## Strategi Scraping per Marketplace

| Marketplace | Approach | Status |
|---|---|---|
| Tokopedia | SSR HTML + `__NEXT_DATA__` parsing, fallback ZenRows JS | Adapter siap, parser placeholder |
| Shopee | Internal API `/api/v4/search`, ZenRows premium proxy | Adapter siap, parser placeholder |
| Blibli | Public search API (paling mudah) | Adapter siap, parser placeholder |
| Lazada | SSR HTML, ZenRows JS rendering | Adapter siap, parser placeholder |
| TikTok Shop | **Skip MVP** — disarankan pakai Apify actor | Adapter stub |

Parser konkret di-defer ke fase berikutnya. Skeleton sengaja dibuat agar tiap marketplace bisa diiterasi independen tanpa men-touch kode lain (Open/Closed).

## Anomaly Rules (default)

Listing di-flag (tetap disimpan, tidak dihitung di insight) jika:

1. **Title mismatch** — judul listing tidak menyerupai produk/keyword (similarity < 0.45)
2. **Below min guard** — harga < `product.minPrice` (set per produk)
3. **Above max guard** — harga > `product.maxPrice`
4. **IQR outlier** — di luar Q1 − 1.5·IQR atau Q3 + 1.5·IQR dari kohort listing produk yang sama
5. **No stock** — stok ≤ 0

Rules pluggable: tambah class baru yang implementasi `AnomalyRule`, register di `AnomalyRuleSet.default()`.

## Deployment Recommendations

### Railway (paling cepat)
- Service 1: web (`npm run start` setelah `npm run build`)
- Service 2: worker (`npm run worker:start`)
- Plugin: PostgreSQL + Redis
- Cron service: `schedule:scrape` & `schedule:report`

### Self-host (Hetzner / Contabo + Coolify)
- Lebih murah jangka panjang (~$5/bln VPS)
- Butuh maintenance sendiri

## Roadmap

- [ ] Implementasi parser konkret untuk Tokopedia (paling mudah)
- [ ] Implementasi parser Blibli
- [ ] Shopee + Lazada (butuh ZenRows aktif)
- [ ] PDF report generator (`@react-pdf/renderer`)
- [ ] Auto-email report ke pusat (Nodemailer + SMTP)
- [ ] Telegram/WhatsApp webhook untuk anomaly alerts
- [ ] Multi-tenant (kalau perlu dijual ke distributor lain)
- [ ] Public API untuk integrasi pusat

## Catatan Legal

Scraping marketplace teknisnya bisa, tapi melanggar ToS sebagian besar marketplace.
Untuk pemakaian internal *business intelligence* oleh distributor, risiko praktis rendah, tapi sebaiknya:
- Rate limit pelan (`SCRAPER_REQUEST_DELAY_MS` default 1500ms)
- Tidak republish data ke publik
- Hanya untuk konsumsi internal
- Pertimbangkan partner program marketplace untuk akses data resmi jangka panjang.
# merchant-scout
