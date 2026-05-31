# Ops Runbook

Catatan operasional untuk demo & maintenance harian Merchant Scout.

---

## 1. Demo end-to-end dengan store NYATA

Skenario yang dipakai saat demo ke stakeholder. Tujuannya: dashboard,
listing table, dan report Excel terisi data **asli** dari Tokopedia,
bukan dummy fiktif.

### 1.1. Prasyarat

- Postgres + Redis sudah jalan (`npm run infra:up`).
- Migrasi sudah diterapkan (`npm run db:push`).
- Marketplaces, brand, dan kategori sudah ada (`npm run db:seed`).
- Minimal sudah ada produk Adata/Kingston dengan `reference_price`,
  `min_price`, `max_price` terisi. Tambahkan via UI:
  `/products/new` → tab "Import dari URL Tokopedia".
- `.env`:
  - `DATABASE_URL`, `REDIS_URL` ter-set.
  - Opsional: `ZENROWS_API_KEY` jika sering kena 403 dari Tokopedia.
  - `SCRAPER_STRATEGY=tiered` (default — direct dulu, fallback ZenRows).

### 1.2. Isi daftar toko

Edit `scripts/demo-stores.txt`, satu URL per baris. Contoh isi yang
direkomendasikan untuk distribusi harga yang menarik:

```text
https://www.tokopedia.com/adata-official
https://www.tokopedia.com/kingston-official
https://www.tokopedia.com/<dealer-reseller-1>
https://www.tokopedia.com/<dealer-reseller-2>
https://www.tokopedia.com/<dealer-reseller-3>
```

Resep umum: 1–2 Official Store sebagai baseline + 3–5 dealer reseller
nyata supaya muncul anomali yang reportable (below_min, IQR outlier,
title mismatch).

### 1.3. Jalankan seed real

```bash
# Pakai default file scripts/demo-stores.txt, scrape semua produk
# dengan reference_price, sekaligus bersihkan dummy seed lama.
npm run demo:seed-real -- --cleanup

# Filter ke brand tertentu saja
npm run demo:seed-real -- --brands adata,kingston --cleanup

# Ad-hoc tanpa file (positional URL):
npm run demo:seed-real -- https://www.tokopedia.com/adata-official \
                          https://www.tokopedia.com/kingston-official

# Cuma import store + bikin scrape_targets (tidak scrape):
npm run demo:seed-real -- --no-scrape
```

Yang script lakukan:

1. (Opsional) Hapus listing & dealer hasil `scripts/seed-listings.ts`
   (job dengan `strategy='seed'`, store dengan `externalId LIKE
   'seed-dealer-%'`).
2. Import setiap URL via `StoreImporterRegistry` — sama persis dengan
   tombol "Tarik data" di `/stores/new`. Upsert ke tabel `stores`.
3. Bikin `scrape_targets` untuk tiap (produk × store) yang lolos filter.
4. Jalankan `ScrapeService.run` **inline** (sequential) untuk setiap
   target. Tidak butuh `npm run worker` running. Setiap target =
   1 GET ke Tokopedia, jadi tunggu sebentar.

### 1.4. Verifikasi

- `/stores` — store yang baru di-import muncul dengan tier asli
  (Official/Gold/Regular).
- `/listings` — listing nyata dari Tokopedia, lengkap dengan link
  produk yang bisa di-klik.
- `/jobs` (atau tabel `scrape_jobs`) — status `succeeded`, items found
  & accepted.
- `/reports` → "Generate" → tunggu worker selesai → download Excel.

### 1.5. Troubleshooting

| Gejala | Kemungkinan sebab | Aksi |
| --- | --- | --- |
| `tidak ada importer untuk URL ini` | URL bukan Tokopedia | Hanya hostname `tokopedia.com` yang didukung. Tunggu importer Shopee/Blibli/Lazada. |
| `tidak bisa menentukan externalId/slug` | Tokopedia render JS / __NEXT_DATA__ berubah | Coba ulangi (cache di sisi mereka), atau set `SCRAPER_STRATEGY=zenrows`. |
| Banyak `target=N ✗ Tokopedia GraphQL 403` | IP anda di-throttle | Set `ZENROWS_API_KEY` di `.env`, lalu ulangi. |
| Listings masuk tapi banyak `title_mismatch` | Keyword di produk terlalu generic | Edit produk → set `keywords[0]` yang lebih spesifik. |

---

## 2. Trigger scrape ad-hoc dari UI

`/targets` → tombol **"Run now"** per baris.

- **Default (inline)**: route `/jobs/run/:targetId` memanggil
  `ScrapeService.run()` langsung, lalu redirect ke `/jobs?ran=<jobId>`.
  Tidak butuh `npm run worker` — cocok untuk demo. Banner di `/jobs`
  menampilkan ringkasan (found / accepted / status).
- **Mode queue**: tambahkan `?mode=queue` di URL (mis. `/jobs/run/12?mode=queue`)
  untuk enqueue ke BullMQ. Worker (`npm run worker`) harus running supaya
  job benar-benar diproses.

> Catatan: scrape inline blocking — request browser tertahan ~5–15 detik
> per target (network call ke marketplace). Itu wajar; jangan refresh.

---

## 3. Scrape mingguan via worker

Mode produksi (bukan demo):

```bash
# Terminal 1: worker BullMQ
npm run worker

# Terminal 2: trigger sekali (atau set sebagai cron Senin 06:00)
npm run schedule:scrape
```

Report mingguan:

```bash
npm run schedule:report
```

---

## 4. Hapus data demo

Kalau perlu reset bersih sebelum demo ulang:

```bash
# Cleanup saja (hapus dummy dealer + synthetic listings hasil
# seed-listings.ts), tanpa import store baru:
npm run demo:seed-real -- --cleanup
# (kalau scripts/demo-stores.txt kosong & tidak ada URL di argv,
#  script akan exit normal setelah cleanup selesai.)
```

Atau hapus manual via SQL:

```sql
DELETE FROM listings WHERE job_id IN (
  SELECT id FROM scrape_jobs WHERE strategy = 'seed'
);
DELETE FROM scrape_jobs WHERE strategy = 'seed';
DELETE FROM stores WHERE external_id LIKE 'seed-dealer-%';
```
