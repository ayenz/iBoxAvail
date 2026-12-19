# iBoxAvail

Pantau stok online **ibox.co.id** per varian dalam satu layar, tanpa harus klik satu-satu di
situs iBox. Kategori saat ini: **iPhone**, **iPad**, **Mac** (MacBook, iMac, Mac mini, Mac Studio), **Watch**, dan **Music** (AirPods).
UI berbahasa Inggris, tema default terang.

- Backend: Node + Express + axios. Menarik data dari API katalog iBox tiap N menit,
  menyimpan snapshot ke `data/`, mencatat perubahan stok (restock / habis / harga).
- Frontend: Vue 3 + Vite + Tailwind. Tab per kategori, grid per model, tabel, filter facet
  (dilipat di tombol "Filters"), watchlist dengan notifikasi restock, update langsung via SSE.

## Menjalankan

```bash
npm install
npm run dev        # server :3000 + vite :5173 (buka http://localhost:5173)
```

Produksi (satu proses, frontend sudah di-build):

```bash
npm run build
npm start          # http://localhost:3000
```

Cek data cepat di terminal tanpa UI:

```bash
npm run fetch
```

## Konfigurasi

Lihat `.env.example` (`PORT`, `REFRESH_MINUTES`). Kategori yang dipantau ada di
`server/config.js` (`categories`): iPhone (810), iPad (770), Mac (757), Watch (844), Music (780).
Aturan parsing per kategori (atribut varian, bagian label baris, facet filter, urutan model) ada di
`server/profiles.js`; kategori baru = satu entri config + satu profil.

Sebagian produk iBox bertipe `simple` (tanpa varian), misalnya hampir semua AirPods. Profil yang
memerlukannya menyalakan `allowSimple: true`; collector mengubah produk seperti itu menjadi satu
varian tunggal, warnanya diambil dari `filterable_attributes`. Khusus Music, satu kartu mewakili
satu lini (AirPods Max) dan barisnya adalah produk (AirPods Max 2, AirPods Max USB-C).

Setiap profil mengembalikan `rowParts`: collector hanya menampilkan bagian yang benar-benar
berbeda di dalam satu model, jadi dimensi yang konstan (Apple Watch Ultra yang cuma 49 mm,
Mac dengan satu konfigurasi core) tidak mengotori label baris. Khusus Apple Watch, warna casing
dan warna tali digabung jadi satu kolom "colorway" (dua swatch) supaya grid-nya padat, bukan
diagonal setengah kosong.

## Stok di cabang (toko fisik)

Angka utama di aplikasi adalah stok online (gudang). Ketersediaan di toko fisik diambil
**live saat diminta**, tidak ikut snapshot berkala:

- **Per varian**: ikon pin di sel grid atau baris tabel membuka panel berisi cabang yang
  punya varian itu, diurutkan dari yang terdekat. Titik acuan jaraknya bisa dipilih (kota
  seed) atau memakai lokasi perangkat.
- **Per cabang**: tombol "Branch" memilih satu cabang, lalu aplikasi mengecek seluruh varian
  yang sedang tampil (maksimal `stores.maxBranchCheckSkus`) di cabang itu. Hasilnya jadi titik
  biru di tiap sel plus filter "At this branch".

Catatan penting soal endpoint iBox: ia hanya mengembalikan cabang yang **punya stok**, maksimal
25 cabang terdekat, dan tidak menyebut jumlah unit. Karena itu pengecekan per cabang dilakukan
dari koordinat cabang itu sendiri, sehingga cabang tersebut selalu masuk 25 terdekat kalau
memang punya stok. Hasil di-cache `stores.availabilityTtlSeconds` detik.

## Deploy

Aplikasi dibungkus sebagai container Docker dan diletakkan di belakang reverse proxy
(nginx). Satu perintah untuk deploy ulang:

```bash
cp deploy.env.example deploy.env   # sekali saja, isi host dan path punya sendiri
./deploy.sh                        # rsync + docker build + restart container
```

`deploy.sh` idempoten: folder `data` dan konfigurasi nginx tidak disentuh. Image selalu
dibangun dengan `--pull`, jadi menjalankan `./deploy.sh` lagi juga cara memasang rilis keamanan
Node.js terbaru. Semua
pengaturan dibaca dari `deploy.env` (tidak masuk git) atau dari environment:
`HOST`, `REMOTE_DIR`, `PORT`, `BASE_PATH`, `IMAGE`, `CONTAINER`, `AUTH_CHECK_URL`, `API_TOKEN`.

Container mendengarkan di `127.0.0.1:$PORT` saja, jadi tidak terbuka langsung ke
internet, dan folder `data` di-bind mount supaya snapshot serta riwayat perubahan
tetap ada saat container dibuat ulang.

### Melayani di sub-path

Kalau proxy menyajikan aplikasi di sub-path, dua hal harus cocok:

1. Build dengan `BASE_PATH=/subpath/` supaya URL aset ikut membawa prefiks itu.
2. Proxy memotong prefiks tersebut, yaitu `proxy_pass` yang diakhiri garis miring,
   sehingga aplikasi tetap merasa berada di root.

Contoh blok nginx (pakai `^~` agar menang atas location regex, dan tanpa buffering
supaya update live lewat SSE tidak tertahan):

```nginx
location ^~ /subpath/ {
    proxy_pass http://127.0.0.1:3010/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_read_timeout 1h;
}
```

### Gerbang login (opsional)

`server/auth.js` bisa menaruh aplikasi di balik sesi milik situs lain: isi
`AUTH_CHECK_URL` dengan endpoint yang menerima cookie browser dan menjawab
`{ "authenticated": true|false }`. Tanpa variabel itu gerbangnya mati, yang memang
dipakai saat pengembangan lokal. Hasilnya di-cache sebentar per cookie, dan bila
endpoint tidak terjangkau aplikasi menolak akses, bukan membukanya.

### Token API (opsional)

Supaya aplikasi lain bisa memakai API tanpa sesi browser, isi `API_TOKEN` (minimal 32
karakter, misalnya dari `openssl rand -hex 32`), lalu kirim
`Authorization: Bearer <token>`. Token hanya berlaku untuk path `/api/`, tidak untuk halaman;
token yang salah langsung dijawab 401. Kalau kosong atau terlalu pendek, fitur ini mati.

## Sumber data

`https://jeanne.eraspace.com/products/api/v4.1` (backend katalog Erajaya yang dipakai ibox.co.id):

| Endpoint | Fungsi |
| --- | --- |
| `GET /categories?store_code=ibox` | pohon kategori + urutan resmi |
| `GET /products/?category_id=810&page=1&limit=50&store_code=ibox` | daftar produk per kategori |
| `GET /products/{url_key}?store_code=ibox` | detail produk termasuk semua varian + qty (iPhone: Model/Kapasitas/Warna; iPad: Konektivitas/Kapasitas/Kaca Layar/Warna; Mac: Prosesor/Memori/Penyimpanan/Warna; Watch: Material/Konektivitas/Ukuran Casing/Ukuran Tali/Finishing/Warna Tali; produk `simple`: tidak ada varian, pakai field produk + `filterable_attributes`) |
| `GET /products/classify-attributes?store_code=ibox&sku=…&sku=…` | harga & qty per SKU (batch) |

Header wajib: `Source: ibox`, `device-id: <uuid>`.

Endpoint cabang ada di layanan lain, `https://jeanne.eraspace.com/shippings/v2`, dengan header
`x-source: ibox`:

| Endpoint | Fungsi |
| --- | --- |
| `GET /store/?lat=&lng=&store=1170&range=` | 25 cabang terdekat dari satu titik (tanpa info stok) |
| `GET /o2o/store?lat=&long=&sku=<base64>&store=1170&qty=1&range=` | cabang yang punya SKU itu; **sku wajib base64**, parameternya `long` bukan `lng` |

`POST /o2o/store/check-stock` ada juga tapi butuh login, dan tidak dipakai.

Catatan: angka stok adalah stok online / gudang pusat, bukan per toko fisik (rencana berikutnya).
