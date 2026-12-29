# Aiverse v0.6.9

**Aiverse — Assistant Intelligent Multiverse.** Bot Telegram serba bisa.
Modul pertama: **downloader** dari gudang channel Telegram milik sendiri,
ditambah **chat AI gratis**, **Mini App katalog**, dan **Studio
produksi konten**, dan **Downloader YouTube/TikTok beta admin** (v0.5.1), dan **Mode Modder
bedah APK beta admin** (v0.6.6).

Cara kerja downloader-nya: file disimpan sekali di channel gudang privat,
bot mengindeksnya otomatis, lalu pengguna mencari judul dan bot meneruskan
file yang sama memakai `file_id` Telegram. Bot tidak mengunduh dan tidak
mengunggah ulang, jadi file 1–2 GB terkirim secepat forward biasa dan tidak
kena batas upload bot 50 MB.

## Fitur v0.6.9

- **Keputusan topup Vplaystore** (v0.6.9) — notifikasi topup kini
  bertombol **Setujui/Tolak**; balasan teks admin seperti "oke acc"
  mengutip notifikasi juga dipahami sebagai persetujuan (tidak jatuh
  ke chat AI). Status order bisa dicek aplikasi lewat
  `GET /api/vplay-topup?code=VP-XXXXXX`.
- **Function diringkas** (v0.6.8) — 12 function lama digabung jadi
  4 function aktif (`api/index.js`, `api/webhook.js`, `api/worker.js`,
  `api/miniapp.js`) lewat rewrite `vercel.json`; semua URL publik
  tetap sama. File function lama tetap di repo tapi dikecualikan
  deploy lewat `.vercelignore` supaya tidak memakan kuota 12
  Serverless Function paket Hobby.
- **Trigger topup Vplaystore** (v0.6.7) — endpoint publik
  `POST /api/vplay-topup` menerima order topup saldo dari APK
  Vplaystore saat pembeli menekan "Saya Sudah Bayar": nominal
  Rp3.000/Rp5.000/Rp10.000 divalidasi, bonus promo top up pertama
  25% dihitung server, order disimpan di Upstash
  (`vplaystore:topups`, dedupe per kode order), dan admin langsung
  dinotifikasi lewat Telegram untuk verifikasi mutasi AfiStore.
- **Mini App katalog** — tombol **Buka Katalog** di `/start` atau perintah
  `/katalog`: grid poster 2 kolom, pencarian, chip kategori
  Film/Anime/Musik/Dokumen/APK, ketuk kartu lalu **Kirim ke chat saya**.
  File tidak ketemu bisa di-**Request** ke admin. Identitas pengguna
  divalidasi server dari initData Telegram; katalog tidak membocorkan
  `file_id`, poster thumbnail dilayani proxy bertanda tangan berumur pendek.
  Header katalog memakai foto profil bot asli (dilayani `/api/avatar`
  dari server, token tidak bocor) dengan background aurora beranimasi,
  bintang berkelip, kartu kaca, dan skeleton saat memuat — animasi
  ringan dan mati bila perangkat meminta reduced-motion.
- `/cari <judul>` dan bahasa biasa (`carikan avengers endgame 480`) —
  hasil tampil sebagai tombol, ketuk untuk mengunduh.
- `/list` — file terbaru di gudang.
- Deep link `https://t.me/<usernamebot>?start=dl_<id>` — langsung mengunduh.
- Auto-index: file yang masuk channel gudang langsung tercatat
  (judul dari baris pertama caption, kualitas, ukuran, durasi, kategori,
  thumbnail poster). Kategori ditebak dari jenis file/judul, atau dipaksa
  lewat baris caption `Kategori: Anime`.
- Chat AI bebas + `/ai <pertanyaan>`, ingatan 6 pesan terakhir, `/lupa`.
  AI diberi tahu seluruh fitur Aiverse yang tersedia (termasuk Mini App
  katalog dan Studio) serta fitur yang belum ada; pertanyaan "fitur apa
  saja" dijawab langsung oleh bot dari daftar resmi, bukan model AI.
- **Studio produksi konten** — `/studio`, `/antrean`,
  `/hasil`. Rekaman gameplay yang diupload ke channel privat
  **Aiverse Studio Storage** (bot jadi admin, kirim sebagai File/Dokumen
  supaya tidak dikompres) otomatis masuk antrean produksi di Upstash,
  terpisah dari katalog file. Caption rekaman memakai baris
  `Judul:`, `Game:`, `Misi:`, `Output:` (`panjang`, `short`, atau
  `panjang+short`), dan `Catatan:` (timestamp momen penting).
  Dapur produksi di komputer Muse membaca antrean dan mengubah status
  job (`antrean → dibedah → naskah → voice → editing → preview →
  disetujui`/`revisi`) lewat API worker `POST /api/studio` yang
  dilindungi header `x-studio-secret` = env `STUDIO_WORKER_SECRET`;
  admin diberi tahu setiap status berubah. Hasil produksi berhenti di
  **preview** dulu: admin menerima videonya dengan tombol
  **Setujui**/**Revisi** dan tidak ada yang dijadwalkan ke platform
  sebelum disetujui (hasil yang disetujui di-hold menunggu perintah
  admin). Sesudah disetujui, admin cukup menulis perintah jadwal bahasa
  biasa, misalnya `Jadwal hari selasa jam 11 pagi di 3 platform`:
  bot mengenalinya sebelum chat AI, menyimpan `scheduleAt` + platform
  (YouTube/TikTok/Threads) di job berstatus `jadwal`, dan membalas
  konfirmasi hari/tanggal/jam WIB. Hasil juga bisa diupload balik ke channel Studio dengan
  caption `Hasil: job-xxxx` (+ opsional `Judul Hasil: ...`): job itu
  masuk preview yang sama, `/hasil` memutar hasil terakhir
  (preview/disetujui/selesai), dan hasil revisi baru kembali ke
- **Studio klien beta** — klien undangan (admin: `/beta <ID>`,
  `/topup <ID> <token>`, `/ban`, `/unban`, `/klien`) mengirim rekaman
  langsung ke bot dengan caption `Judul:`/`Game:`/`Misi:`/`Suara:`
  (cowo/cewe)/`Catatan:`. Saldo token per akun (`/saldo`, `/riwayat`,
  `/kode` pairing AfiStore): 1 video normal 250.000 token (setara
  Rp500; paket coba Rp2.000 = 1M token = 4 video), tarif 250
  token/detik kerja aktif, minimum 250 ribu, cap 500 ribu per job.
  Token ditahan saat rekaman diterima, dipotong saat klien menyetujui
  preview, kembali penuh bila job gagal. Job ber-pemilik: klien hanya
  melihat antrean/hasilnya sendiri dan hanya pemilik yang bisa
  Setujui/Revisi. Rekaman diteruskan bot ke channel Studio memakai
  file_id. Pembelian token AfiStore adalah fase berikutnya.
  preview, tanpa membuat antrean baru. Watcher di komputer Muse
  mendeteksi job baru/revisi lewat sinyal publik
  `GET /api/studio-signal` yang hanya berisi ID job antrean/revisi,
  ID + `scheduleAt` + platform job `jadwal`, dan hitungan status —
  tanpa judul, `file_id`, atau data pribadi. Job `jadwal` membangunkan
  worker penjadwalan di komputer Muse.
- **Downloader YouTube/TikTok (v0.5.1, beta khusus admin)** — tab ketiga
  **Downloader** di Mini App atau perintah `/downloader`: tempel link,
  pilih Video (MP4 360p–1080p) atau Audio (MP3/M4A), progress tampil
  langsung, hasil dikirim ke chat. Mesin yt-dlp jalan sebagai worker
  script di komputer Muse (bukan agen AI per job) dan berbicara ke
  `POST /api/dl-worker` ber-header `x-downloader-secret` = env
  `DOWNLOADER_WORKER_SECRET`; hasil dikirim worker sebagai chunk ke
  Upstash, dirakit Vercel, lalu diupload ke Telegram memakai token bot
  yang hanya ada di Vercel. `file_id` hasil di-cache sehingga unduhan
  yang sama berikutnya instan. Batas beta: khusus admin, durasi
  maksimal 60 menit, hasil maksimal 48 MB, satu job aktif, tanpa
  playlist/privat/berbayar/DRM, tanpa cookies. Instagram belum
  didukung (spike dari VM timeout). Sejak v0.6.6 worker mengirim
  heartbeat tiap 20 detik dan job aktif yang tidak bergerak >90 detik
  (worker mati di tengah jalan) otomatis diambil ulang worker
  berikutnya, tidak nyangkut di 0%.
- **Mode Modder (v0.6.6, beta khusus admin)** — perintah `/modder`,
  lalu admin kirim file APK sebagai dokumen (maks 20 MB, batas unduh
  bot) dengan caption pertanyaan opsional. Job masuk antrean Upstash,
  watcher di komputer Muse membangunkan Muse yang membongkar APK
  memakai skill REA (1 part = 1 target + 1 pertanyaan), lalu laporan
  atau file hasil dikirim balik ke Telegram disertai tombol opsi
  lanjutan: laporan lengkap, ekstrak aset, cari string/URL, bedah
  class/fungsi, bandingkan versi, selesai + hapus file. API worker
  `POST /api/modder-worker` memakai secret yang sama dengan
  Downloader; sinyal publik `GET /api/modder-signal` hanya ID antrean.
  SOP lengkap di `MODE-MODDER.md`.
- Admin: `/status`, `/hapus <id/judul>`, `/index` (balas pesan file),
  kirim file langsung ke bot untuk mengindeks.
- Pengguna biasa tidak bisa menambahkan file; anti-spam dan anti-duplikat
  webhook bawaan.

## Arsitektur

```text
Pengguna ── Telegram ──> Webhook Vercel (api/webhook.js)
                              │
                              ├─ lib/aiverse.js  (otak bot, tanpa dependency)
                              ├─ Upstash Redis   (index file + ingatan AI)
                              ├─ Kilo AI Gateway (AI gratis tanpa key)
                              │    atau OpenRouter :free (bila key diisi)
                              └─ Channel gudang  (file asli, diteruskan via file_id)
```

Hosting Vercel gratis, jalan 24 jam, HP tidak perlu menyala.

## Cara pasang

### 1. Buat bot di BotFather

Chat [@BotFather](https://t.me/BotFather), kirim `/newbot`, nama `Aiverse`,
username misalnya `AiverseBot` (harus berakhiran `bot` dan belum dipakai).
Simpan tokennya, **jangan kirim token ke chat mana pun**.

### 2. Buat channel gudang

Buat channel Telegram **privat** baru, misalnya `Aiverse Storage`, lalu
tambahkan bot Aiverse sebagai **admin** channel itu. Tanpa status admin,
bot tidak menerima pemberitahuan file baru.

### 3. Buat index persisten (Upstash Redis gratis)

Daftar di [upstash.com](https://upstash.com), buat database Redis gratis,
salin **REST URL** dan **REST TOKEN**-nya. Tanpa ini bot tetap jalan, tapi
index file hilang setiap server restart.

### 4. Push ke GitHub dari Termux

Ekstrak ZIP, lalu:

```fish
cd ~/aiverse
git init
git add -A
git commit -m "Aiverse v0.1: downloader gudang channel + chat AI"
git branch -M main
git remote add origin https://github.com/Vyoker/aiverse.git
git push -u origin main
```

Repo `aiverse` buat dulu di GitHub (privat disarankan) **tanpa** README,
license, dan .gitignore bawaan, supaya push pertama tidak ditolak
`fetch first`. Bila repo terlanjur punya commit awal bawaan dan isinya
memang belum penting, cek dulu dengan `git fetch origin` dan
`git log --oneline origin/main -3`, lalu timpa dengan
`git push --force-with-lease -u origin main`.
Bila nama repo lain, sesuaikan alamat `origin`-nya.

### 5. Deploy ke Vercel + isi Environment Variables

Import repo di [vercel.com](https://vercel.com), framework preset
**Other**, tanpa build command. Isi Environment Variables:

| Nama | Isi |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | token dari BotFather |
| `ADMIN_IDS` | kosongkan dulu, diisi di langkah 7 |
| `STORAGE_CHANNEL_ID` | kosongkan dulu, diisi di langkah 7 |
| `STUDIO_CHANNEL_ID` | ID channel rekaman Studio, kosongkan dulu |
| `STUDIO_WORKER_SECRET` | kata acak panjang untuk API worker Studio |
| `UPSTASH_REDIS_REST_URL` | dari Upstash |
| `UPSTASH_REDIS_REST_TOKEN` | dari Upstash |
| `WEBHOOK_SECRET` | kata acak panjang bebas, catat untuk langkah 6 |
| `AI_PROVIDER` | `kilo` (gratis tanpa key) |
| `AI_MODEL` | `kilo-auto/free` |

Deploy, catat alamatnya, misalnya `https://aiverse.vercel.app`.
Buka alamat itu di browser: harus tampil JSON `Aiverse` versi `0.6.0`.
Mini App katalog ada di `/api/app` pada alamat yang sama; tombol bot
menunjuk ke sana secara bawaan, bisa diganti lewat env opsional
`MINIAPP_URL` (alamat penuh) atau `PUBLIC_URL` (alamat dasar).

### 6. Pasang webhook dari Termux

```fish
cd ~/aiverse
set -x TELEGRAM_BOT_TOKEN 'token-dari-botfather'
set -x WEBHOOK_SECRET 'kata-rahasia-yang-sama-dengan-di-vercel'
node scripts/set-webhook.mjs https://aiverse.vercel.app
```

Bila `node` belum ada di Termux: `pkg install nodejs`.
Berhasil bila tampil `Bot siap: @usernamebot`.

### 7. Kunci admin + channel gudang

1. Chat bot-nya, ketik `/myid`, salin ID kamu.
2. Upload satu file percobaan ke channel gudang, lalu **forward** postingan
   itu ke bot. Bot membalas ID channel-nya.
3. Isi `ADMIN_IDS` dan `STORAGE_CHANNEL_ID` di Vercel, lalu **Redeploy**.
4. Ketik `/status` ke bot: harus tampil jumlah file, index persisten `ya`,
   dan channel gudang terkunci.

### 8. Isi gudang dan tes

Upload file ke channel gudang dari akun pribadimu (bisa sampai 2 GB per
file) dengan caption seperti ini supaya judulnya rapi:

```text
Title: Avengers: Endgame (2019)
Quality: 480
Kategori: Film
```

Baris pertama caption jadi judul yang dicari pengguna. File lama yang sudah
ada di channel sebelum bot jadi admin tidak terindeks otomatis; forward
file-nya ke bot (sebagai admin) atau balas dengan `/index`.

Tes: `/cari avengers`, ketuk tombolnya, file harus datang. Lalu chat bebas
apa saja untuk mengetes AI-nya.

## Catatan jujur

- **AI gratis bisa lambat.** Kilo tanpa key teruji menjawab dalam 15–51
  detik. Bot menampilkan pesan `Aiverse lagi mikir...` yang berubah jadi
  jawaban. Untuk AI lebih cepat, buat key gratis di
  [openrouter.ai](https://openrouter.ai), isi `OPENROUTER_API_KEY`,
  `AI_PROVIDER=openrouter`, `AI_MODEL=openrouter/free`. Kode menolak model
  OpenRouter yang bukan varian gratis.
- **Privasi AI gratis:** model gratis bisa memakai isi chat untuk pelatihan.
  Bot sudah memperingatkan pengguna di `/help`; jangan kirim data sensitif.
- **Isi gudang tanggung jawab pemilik bot.** Mesin ini untuk koleksi milik
  sendiri. Membagikan file berhak cipta ke publik bisa membuat bot dan
  channel dilaporkan dan diblokir Telegram.
- `/hapus` hanya menghapus dari index pencarian, file di channel gudang
  tetap ada dan bisa diindeks ulang.
- Batas anti-spam: 20 pesan/menit, chat AI 10/menit per pengguna.

## Tes lokal

```fish
node test-local.js
```

34 tes dengan Telegram, Redis, dan AI mock: auto-index, kunci channel,
pencarian, unduh via tombol dan deep link, bahasa biasa, chat AI, tolak
unggahan pengguna biasa, hak admin, anti-duplikat webhook, kategori +
thumbnail, validasi initData Mini App, katalog aman tanpa `file_id`,
proxy poster bertanda tangan, kirim file dan request dari katalog,
tombol web_app di `/start` dan `/katalog`, PP bot `/api/avatar`
dan background animasi katalog, serta Studio: caption rekaman,
antrean channel Studio terpisah dari katalog, menu khusus admin,
API worker ber-secret, pengiriman hasil, edit caption yang tidak
mengulang produksi, gerbang preview Setujui/Revisi (hasil balik,
callback admin, non-admin ditolak, hasil revisi kembali ke preview),
dan sinyal publik Studio yang hanya berisi ID + hitungan.

## Rencana modul berikutnya

Belum dikerjakan, menunggu keputusan: downloader link YT/TikTok/IG,
pencari web, pengingat, pembuat caption/poster, statistik pengguna, dan
mode grup. Satu modul sekali jalan, diuji dulu sebelum rilis.
