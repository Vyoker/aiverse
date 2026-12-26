# Plan Aiverse untuk Klien — Sistem Token

Dibuat 26 Desember 2026 malam atas perintah Alfi: "Plan dulu".
Status: **plan, belum disetujui untuk dibangun.** Tidak ada kode yang diubah
oleh dokumen ini. Aiverse saat ini v0.3.4, Studio masih khusus admin.

## Tujuan

Klien umum bisa memakai Aiverse Studio lewat @AiversecBot: kirim rekaman
gameplay, terima Short jadi (voice universal cowo/cewe, subtitle beat-locked,
thumbnail, judul/deskripsi/hashtag), bayar memakai saldo token yang berkurang
sesuai lama pengerjaan.

Bukan tujuan fase ini:

- Menjadwalkan/upload ke akun YouTube/TikTok/Threads klien (klien upload
  sendiri dari hasil; kita tidak pernah minta password klien).
- Memakai suara Vyoker normal untuk klien (khusus konten pribadi Alfi).
- Menjual akses gudang film/katalog Alfi. Token hanya untuk Studio dan AI;
  katalog tidak dijadikan produk berbayar (risiko hak cipta).
- QRIS di dalam bot. Penjualan digital di dalam Telegram wajib Telegram
  Stars. QRIS hanya untuk produk web terpisah di luar Telegram, fase lain.
- Janji unlimited atau selesai instan. Worker produksi masih satu Muse.

## Koreksi angka token (keputusan utama)

Usulan awal Alfi: Rp2.000 = 1M token, potong 1 token/detik lama pengerjaan.
Hitungannya: 1M token pada 1/detik = 277 jam kerja. Satu Short terukur
±10 menit produksi (Eurovoid dan Zombie Paling Aneh, 26 Des 2026), jadi
1M token = ±1.666 Short dan pendapatan ±Rp1,2/video. Terlalu murah untuk
kapasitas satu worker.

Dua skema koreksi, salah satu harus dipilih Alfi sebelum dibangun:

| Skema | Harga paket coba | Potongan Studio | 1 Short ±10 menit |
|---|---|---|---|
| **A (rekomendasi)** | Rp2.000 ≈ 6 Stars = 1M token | 1.000 token/detik | ±600 ribu token, sisa ±400 ribu |
| B | Rp2.000 ≈ 6 Stars = 600 token | 1 token/detik | ±600 token, habis pas |

Rekomendasi A karena angka "1M token" kuat untuk promosi dan sisa token bisa
dipakai chat AI/tools ringan, sedangkan nilai ekonominya sama dengan B.
Sisa plan ini ditulis memakai skema A; bila Alfi memilih B, semua angka token
dibagi 1.000 dan logikanya tidak berubah.

Catatan jujur: skema A/B sama-sama harga perkenalan yang sangat murah untuk
jasa edit. Tarif dinaikkan bertahap sesudah antrean terbukti ramai, bukan
sebaliknya. Diskon paket besar dibuat tipis karena kapasitas worker langka.

### Paket token usulan (skema A)

Patokan Stars dari PLAN-CUAN-AIVERSE.md: pengguna membayar ±Rp375/Star,
nilai cair ±Rp240/Star, terkunci 21 hari, penarikan minimum 1.000 Stars.

| Paket | Harga | Token | Setara kerja Studio | Perkiraan cair |
|---|---:|---:|---:|---:|
| Coba | 6 Stars (±Rp2.250) | 1M | ±16 menit, 1–2 Short | ±Rp1.440 |
| Kreator | 17 Stars (±Rp6.375) | 3M | ±50 menit, ±5 Short | ±Rp4.080 |
| Studio | 55 Stars (±Rp20.625) | 10M | ±166 menit, ±16 Short | ±Rp13.200 |

Trial beta: akun undangan mendapat 1M token gratis sekali, diberikan admin,
tanpa pembayaran. Trial tidak otomatis untuk semua akun baru (anti multi-akun).

### Tarif potongan

- Studio: 1.000 token/detik kerja aktif worker (skema A).
- Minimum per job Studio: 300 ribu token (setara 5 menit), agar job sangat
  singkat tetap menutup biaya buka-tutup produksi.
- Cap per job: 1,5M token (25 menit). Worker berhenti dan melapor sebelum
  melewati cap; klien memilih top up untuk lanjut atau terima hasil apa adanya
  bila sudah layak preview.
- Chat AI: 10 ribu token/pesan. Katalog, /cari, /saldo, /antrean milik
  sendiri: gratis.
- Tools AI berikutnya (caption/script/hashtag mandiri) diberi tarif flat saat
  fiturnya dibangun, tidak dijanjikan di fase ini.
- Token tidak hangus selama beta; masa berlaku final diputuskan sebelum
  jualan publik dan ditulis di /terms. Saldo tidak bisa ditransfer atau
  dicairkan jadi uang.

### Aturan timer yang adil

- Timer mulai saat worker claim job dan mulai mengerjakan, berhenti saat
  preview terkirim ke klien.
- Waktu antre, waktu menunggu Setujui/Revisi klien, dan waktu worker mati/
  sesi Telegram Web putus tidak dihitung.
- Sebelum job diterima, saldo ditahan (hold) sebesar estimasi 900 ribu token.
  Selesai: dipotong sesuai detik nyata (minimal 300 ribu), sisa hold kembali.
  Saldo kurang dari hold = job ditolak dengan tombol beli token.
- Job gagal karena kesalahan kita: hold kembali penuh, token tidak berkurang.
- Revisi karena kesalahan kita (suara tidak sinkron, subtitle salah, adegan
  tertukar): gratis. Revisi selera (ganti gaya/judul/arah cerita): timer jalan
  lagi, maksimal 1x revisi selera per job, sesudah itu job baru.

## Alur klien

```text
Klien /start
→ akun otomatis terdaftar (user_id Telegram), saldo tampil
→ /saldo  : saldo, hold, riwayat potongan terakhir
→ /beli   : paket token, invoice Telegram Stars (fase 2; beta: trial admin)
→ /studio : menu klien (kirim rekaman, antrean saya, hasil saya, cara pakai)
→ klien kirim video + caption:
    Judul: <judul rekaman>
    Game: <nama game>
    Misi: <misi/tujuan>
    Suara: cowo / cewe
    Catatan: <gaya, momen wajib, larangan>
→ bot validasi: saldo cukup untuk hold, durasi rekaman maks 10 menit,
  ukuran maks 1 GB, tidak ada job aktif lain milik klien, antrean global
  belum penuh, akun tidak di-ban, beta allowlist (fase 1)
→ bot meneruskan video ke channel Aiverse Studio Storage dengan caption
  job + owner, membuat job status antrean, hold token tercatat
→ klien menerima nomor job, posisi antrean, dan estimasi kasar
→ worker claim (timer mulai), unduh dari channel Studio via Telegram Web,
  produksi beat-locked dengan suara universal pilihan klien
→ hasil diupload balik ke channel Studio (caption Hasil: job-xxxx),
  bot mengirim preview + tombol Setujui/Revisi ke klien pemilik,
  timer berhenti, potongan final + sisa saldo diberitahukan
→ Setujui: job selesai, bot mengirim file final + judul/deskripsi/hashtag
  siap salin. Tidak ada penjadwalan ke akun klien.
→ Revisi: klien menulis catatan, job masuk antrean revisi pemilik yang sama.
```

Job admin (Alfi) tetap berjalan seperti sekarang: upload lewat channel
Studio, suara Vyoker normal, preview ke Alfi, perintah jadwal 3 platform
hanya untuk job admin, tanpa potongan token.

## Yang diubah di sistem

### Bot (lib/aiverse.js, target v0.4.0 beta)

- Registrasi akun otomatis + data per user_id di Upstash Redis:
  `aiverse:users` (hash: saldo, hold, total beli/pakai, banned, trial dipakai,
  dibuat), `aiverse:ledger:<userId>` (riwayat topup/hold/potong/refund
  dengan idempotency key per job/event).
- Operasi saldo atomik (script Redis/Lua lewat Upstash REST) untuk
  hold/potong/refund/topup agar saldo tidak minus dan webhook dobel tidak
  memotong dua kali.
- Job Studio ditambah field: `ownerId`, `voice` (cowo/cewe/vyoker-admin),
  `holdTokens`, `startedAt`, `finishedAt`, `chargedTokens`,
  `revisionCount`, `sourceChatId`. Job lama tanpa ownerId dianggap milik
  admin agar antrean/hasil Alfi tidak rusak.
- Menu Studio dibuka untuk klien dengan isolasi pemilik: klien hanya melihat
  job miliknya; callback Setujui/Revisi hanya diterima dari owner job;
  perintah jadwal platform tetap khusus admin.
- Penerimaan video klien di chat privat bot: validasi caption/saldo/batas,
  teruskan file ke `STUDIO_CHANNEL_ID` memakai file_id (tanpa unduh ulang
  oleh bot, menghindari batas unduh Bot API 20 MB), buat job.
- Perintah baru klien: /saldo, /beli, /riwayat, /terms, /paysupport.
  Perintah admin baru: /topup <userId> <token>, /ban, /unban,
  /klien (statistik saldo/job), trial beta.
- Teks bantuan dan prompt AI diperbarui: Studio kini untuk klien bertoken,
  suara universal, hasil upload sendiri; AI tidak boleh mengarang harga di
  luar tabel paket.

### Worker produksi (~/workspace/aiverse-studio-worker + SOP)

- Claim membaca ownerId + voice; timer mulai/berhenti/gagal dilaporkan ke
  API worker ber-secret (`/api/studio`) agar bot menghitung potongan dari
  timestamp server, bukan klaim worker semata.
- Suara klien hanya cowo-universal/cewe-universal sesuai pilihan job;
  vyoker-voice-normal hanya job admin.
- Preview dan hasil akhir diarahkan bot ke owner; worker tidak menghubungi
  klien di luar bot dan tidak menjadwalkan platform untuk job klien.
- Bersih-bersih: rekaman mentah/duplikat di VM dihapus sesudah preview
  terkirim dan masa revisi lewat; simpan final/thumbnail/naskah/judul.
- Antrean adil FIFO; job admin Alfi tidak boleh selalu menyalip klien yang
  sudah membayar (prioritas hanya bila Alfi memerintahkan eksplisit).

### Setting yang perlu Alfi lakukan (tanpa token lewat chat)

1. Pastikan `STUDIO_WORKER_SECRET` di Vercel terisi dan terpisah dari secret
   lain (statusnya belum terkonfirmasi), lalu redeploy bila diubah.
2. BotFather: perbarui daftar command dan deskripsi bot sesudah v0.4.0 siap
   (daftar command disiapkan Muse, Alfi tempel).
3. Fase pembayaran: tidak perlu provider token untuk Stars (mata uang XTR),
   tetapi /terms dan /paysupport wajib ada sebelum invoice pertama.
4. Tentukan daftar klien beta pertama (5–10 orang) untuk allowlist.
5. Tidak ada env baru yang wajib di fase 1 selain yang sudah ada; tarif dan
   paket disimpan sebagai konfigurasi kode agar perubahan harga tercatat di
   git dan tidak diam-diam berubah.

## Batas dan perlindungan

- Beta undangan 5–10 klien, antrean global maks 10 job, 1 job aktif/klien.
- Rekaman maks 10 menit dan 1 GB; output Short 30–60 detik.
- Estimasi selesai ditampilkan sebagai kisaran jujur, bukan janji jam pasti;
  worker satu Muse dan produksi ±10 menit/job di luar antrean.
- Ketentuan (/terms): rekaman milik klien dan klien menjamin hak pakainya;
  rekaman terlihat admin dan Muse selama produksi; retensi channel Studio
  dibatasi dan file VM dibersihkan; konten terlarang (ilegal, SARA/kekerasan
  ekstrem, pornografi, penipuan) ditolak dan bisa di-ban; hasil adalah
  edit AI dari rekaman klien; refund token untuk kegagalan kita, refund
  Stars mengikuti aturan Telegram untuk layanan yang gagal total.
- Anti-abuse: rate limit perintah, trial sekali per akun, ban list, cap job,
  hold saldo sebelum kerja, tidak ada kredit utang.
- Privasi sinyal publik /api/studio-signal tetap tanpa judul/fileId/caption/
  owner; jangan tambah data klien ke sinyal itu.

## Fase pengerjaan

### Fase 0 — Keputusan dan mockup (tanpa kode)

- Alfi memilih skema A atau B, menyetujui paket/tarif/batas di plan ini.
- Muse membuat mockup teks menu klien (/start, /saldo, /beli, /studio,
  pesan hold/potongan) gaya tree Aiverse untuk disetujui Alfi.

### Fase 1 — v0.4.0 beta token gratis

- Akun, saldo, ledger, hold/potong/refund atomik, job ber-owner, upload
  rekaman klien, preview ke owner, timer worker, panel admin topup/ban,
  allowlist beta. Belum ada pembayaran.
- Tes lokal diperluas, lalu tes dua akun asli (admin + satu akun klien):
  job klien tidak terlihat akun lain, callback orang lain ditolak, file
  besar klien sampai ke channel Studio dan bisa diunduh worker, timer dan
  potongan cocok, gagal refund penuh, job admin + jadwal Alfi tidak rusak.
- Beta 5–10 klien trial 1M token; catat waktu kerja nyata per job, revisi,
  dan keluhan. Target lanjut: minimal 10 job klien selesai, potongan token
  tidak diprotes sebagai tidak adil, antrean tidak menumpuk di atas 1 hari.

### Fase 2 — v0.4.1 pembayaran Stars

- Invoice Stars paket Coba/Kreator/Studio, pre-checkout, successful_payment
  idempotent berdasarkan telegram_payment_charge_id, /terms, /paysupport,
  refund Stars untuk kegagalan total.
- Tes pembelian kecil oleh Alfi sendiri dulu sebelum diumumkan.
- Target: penjualan pertama terbukti dan saldo bertambah tepat sekali;
  ingat penarikan minimum 1.000 Stars dan kunci 21 hari.

### Fase 3 — Buka terbatas dan promosi

- Allowlist dibuka bertahap sesuai kapasitas antrean, bukan sekaligus.
- Promosi lewat Short Vyoker: contoh sebelum/sesudah rekaman jadi Short,
  arahkan ke @AiversecBot, harga coba 6 Stars disebut jujur.
- Evaluasi tarif: naikkan potongan/harga bila antrean penuh, jangan turunkan
  hanya demi ramai.

### Fase 4 — Skala (hanya bila antrean membuktikan perlu)

- Jembatan MTProto/local Bot API menggantikan Telegram Web.
- Worker/pipeline yang lebih otomatis untuk langkah rutin, Muse tetap untuk
  bedah/naskah/keputusan kreatif.
- Produk web terpisah dengan QRIS bila trafik di luar Telegram terbukti;
  tidak menjadi tombol pembayaran di bot.

## Risiko utama

- Leher botol satu Muse: penjualan melebihi kapasitas membuat antrean dan
  protes. Mitigasi: beta kecil, cap antrean, estimasi jujur, harga naik saat
  penuh.
- Sesi Telegram Web putus: produksi berhenti, timer tidak jalan, klien
  diberi tahu jujur; MTProto fase 4.
- Nilai cair Stars kecil dan terkunci: paket coba memang perkenalan, bukan
  penghasilan utama; jangan belanjakan Stars yang belum cair.
- Trial multi-akun dan abuse: trial hanya undangan/admin, bukan otomatis.
- Hak cipta: token tidak menjual katalog film; rekaman klien adalah tanggung
  jawab klien, konten curian/terlarang ditolak.
- Revisi selera tanpa batas menghabiskan worker: maks 1x per job pada tarif
  timer, selebihnya job baru.

## Keputusan yang dibutuhkan Alfi

1. Skema A (1M token, potong 1.000/detik) atau B (600 token, potong
   1/detik)?
2. Paket 6 / 17 / 55 Stars dan trial beta 1M token gratis setuju?
3. Batas rekaman 10 menit/1 GB, 1 job aktif/klien, antrean maks 10 setuju?
4. Beta dulu 5–10 klien undangan sebelum pembayaran Stars setuju?
5. Mockup menu klien dibuat dulu sebelum kode, seperti biasa?

Sesudah lima keputusan ini, fase 1 dibangun sebagai v0.4.0, dites, baru
di-push. Plan ini tidak memberi izin membangun sebelum Alfi menyetujui.

## Revisi 26 Des 2026 malam — QRIS dan 10 video per Rp2.000

Keputusan Alfi sesudah plan awal: pembayaran memakai QRIS saja (bukan Stars),
dan intinya **Rp2.000 bisa generate 10 video**. Bagian paket Stars di atas
digantikan revisi ini. Status tetap plan, belum disetujui untuk dibangun.

### Batas aturan Telegram yang menentukan bentuknya

Mini App tetap berada di dalam Telegram, jadi QRIS di dalam Mini App adalah
persis yang dilarang: pembayaran barang/jasa digital di bot dan Mini App
wajib eksklusif Telegram Stars, berlaku "regardless of any other web
portals, apps, services or payment providers" di luar Telegram
(https://core.telegram.org/bots/payments-stars). Telegram juga sudah
memperingatkan developer pada November 2026 bahwa bot/Mini App yang menerima
pembayaran digital non-Stars bisa diblokir tanpa peringatan kedua.

Artinya bentuk yang dipertahankan di plan ini:

- **Pembayaran QRIS hanya di web browser biasa di luar Telegram**
  (Aiverse Web), dipromosikan dari YouTube/TikTok/Threads/web VyokerDEV.
- **Mini App dan bot tidak menampilkan QRIS, tombol beli, atau arahan
  checkout web.** Mini App hanya untuk saldo, antrean, dan hasil.
- Aiverse Web berdiri sebagai produk sendiri: akun, saldo, beli token QRIS,
  status job, dan riwayat. Telegram terhubung untuk upload rekaman besar
  (file_id ke channel Studio) dan pengiriman preview/hasil, karena upload
  video ratusan MB lewat web Vercel tidak layak (batas body request kecil).
- Risiko sisa tetap dicatat jujur: bila Telegram menilai web itu hanya jalan
  pintas checkout untuk token yang dipakai di bot, bot tetap bisa kena
  tindakan. Mitigasinya web benar-benar berfungsi mandiri dan bot tidak
  mengarahkan pembelian. Keputusan menerima risiko ini ada di Alfi.

### Angka baru: Rp2.000 = 1M token = 10 video

- Paket Coba: **Rp2.000 = 1M token**, sekali per akun (paket perkenalan).
- Tarif Studio: **100 token/detik** kerja aktif, **minimum 100 ribu token
  per job**, cap 200 ribu token per job.
- Job normal ±10 menit: timer 60 ribu token, kena minimum 100 ribu, jadi
  1M token tepat untuk 10 video normal. Job panjang di atas ±16 menit
  membayar lebih sesuai timer, sehingga video yang didapat kurang dari 10.
- Chat AI tetap 10 ribu token/pesan; pemakaian chat mengurangi jatah video,
  harus ditulis jujur di halaman paket ("cukup untuk 10 video Studio").
- Paket reguler usulan sesudah paket coba habis: Rp10.000 = 3M token
  (±30 video), Rp25.000 = 10M token (±100 video). Harga per video naik dari
  Rp200 menjadi ±Rp250–333; tetap murah, sedikit lebih masuk akal.
- Konsekuensi kapasitas: satu paket coba = 10 video = ±100 menit kerja
  Muse untuk Rp2.000 kotor. Sepuluh pembeli = 100 video = ±16,7 jam kerja
  untuk Rp20.000. Karena itu penjualan wajib digerbangi kapasitas:
  halaman beli otomatis tutup saat antrean aktif mencapai 10 job dan buka
  lagi saat antrean turun. Token tidak dijual melebihi kemampuan produksi.

### Jalur QRIS dan biayanya

- Payment gateway QRIS persentase murni, contoh Duitku/Midtrans 0,7%:
  transaksi Rp2.000 terpotong ±Rp14, diterima ±Rp1.986. Angka per
  25–26 Des 2026 dari halaman harga penyedia; verifikasi ulang saat daftar,
  termasuk minimum transaksi dan tarif khusus produk digital/gaming.
- Hindari gateway berbiaya tetap per transaksi untuk tiket Rp2.000: contoh
  Tripay Rp750 + 0,7% memakan ±Rp764 (38%) dari satu paket, dan pendaftaran
  barunya sedang ditutup per November 2026.
- Alfi membuat akun merchant gateway sendiri (KYC/KTP atas namanya),
  API key/merchant code dimasukkan sendiri ke env Vercel, tidak lewat chat.
- Webhook callback gateway diverifikasi signature-nya, order_id idempotent:
  callback dobel tidak menambah saldo dua kali. Saldo masuk ke ledger
  Upstash yang sama dengan bot, lalu bot memberi tahu klien saldo bertambah.
- Fase beta boleh manual dulu: QRIS merchant statis + nominal unik, Alfi
  verifikasi mutasi, admin topup token. QRIS pribadi untuk jualan berisiko
  dibatasi bank, jangan dipakai. Otomatisasi gateway sesudah beta terbukti.
- Catatan hosting: menjual lewat Vercel Hobby berisiko melanggar ketentuan
  pemakaian komersial Vercel. Saat penjualan nyata dimulai, pindah ke paket
  berbayar atau hosting lain yang mengizinkan komersial; biaya ini masuk
  hitungan sebelum harga dikunci permanen.

### Koneksi web — Telegram — Muse

```text
Klien buka Aiverse Web di browser HP (dari promosi luar Telegram)
→ login/pairing akun: bot memberi kode 6 digit lewat /kode, klien memasukkan
  kode di web, web terhubung ke user_id Telegram klien
  (alternatif: Telegram Login Widget di web)
→ klien beli paket, bayar QRIS di web, callback gateway menambah saldo
  di Upstash, bot mengirim notifikasi saldo masuk ke klien
→ klien kirim rekaman ke bot seperti plan awal, job ber-owner masuk antrean
→ watcher membangunkan worker Muse, produksi suara universal,
  timer 100 token/detik minimum 100 ribu/job
→ preview Setujui/Revisi dan hasil final dikirim bot ke klien;
  saldo, antrean, dan riwayat terlihat di web dan Mini App (tanpa QRIS)
```

Komponen baru dibanding plan awal: halaman web akun/beli/status, pairing
kode, integrasi gateway + webhook callback, gerbang penjualan mengikuti
antrean. Komponen bot, saldo/ledger, job ber-owner, worker, dan timer tetap
sama seperti plan awal, hanya tarif dan minimumnya yang berubah.

### Fase revisi

1. Fase 0: Alfi menyetujui bentuk QRIS web terpisah + risiko Telegram di
   atas, paket Rp2.000/10 video, dan mockup web + menu klien.
2. Fase 1: v0.4.0 beta token gratis seperti plan awal (tanpa pembayaran),
   tarif baru 100 token/detik minimum 100 ribu/job.
3. Fase 2: Aiverse Web + pairing + QRIS manual nominal unik untuk beta
   berbayar kecil, gerbang antrean aktif.
4. Fase 3: gateway QRIS otomatis (Duitku/Midtrans) sesudah akun merchant
   Alfi siap dan tarif/minimum terverifikasi dari akun aslinya.
5. Fase 4: promosi luar Telegram, buka penjualan bertahap mengikuti
   kapasitas, evaluasi harga reguler dari data antrean nyata.

### Keputusan lanjutan 26 Des 2026 malam

Alfi menyetujui revisi QRIS web terpisah dan memerintahkan mockup dibuat
dulu. Ia juga memutuskan QRIS-nya langsung AfiStore: memakai QRIS statis
AfiStore yang sudah ada (pola yang sama dengan top up Extinct Survival:
satu gambar QRIS untuk semua transaksi, nominal unik per order, tidak ada
callback otomatis, admin mencocokkan mutasi masuk lalu menyetujui order).
Gateway QRIS otomatis bukan jalur awal; dipertimbangkan lagi hanya bila
volume verifikasi manual tidak lagi sanggup.

Bentuk checkout final untuk mockup/beta:

- Produk "Token Aiverse Studio" dijual sebagai produk AfiStore di browser:
  Paket Coba Rp2.000 = 1M token (sekali per akun, 10 video),
  Kreator Rp10.000 = 3M, Studio Rp25.000 = 10M.
- Checkout meminta kode pairing 6 digit dari bot (/kode, berlaku 15 menit)
  agar order terhubung ke user_id Telegram pembeli.
- Total bayar = harga paket + kode unik 3 digit (contoh Rp2.137), order
  berlaku 30 menit, gambar QRIS statis AfiStore ditampilkan.
- Klien menekan "Saya Sudah Bayar"; status menunggu verifikasi. Admin
  mencocokkan mutasi AfiStore (bukan screenshot bukti bayar) lalu
  menyetujui order dari panel/bot admin; token masuk ke ledger dan bot
  memberi tahu klien. Order kedaluwarsa melepas kode uniknya.
- Penjualan tutup otomatis saat antrean aktif 10 job.

Mockup dibuat 26 Des 2026 malam: `mockup-klien-token-afistore.html`
(4 layar: produk AfiStore, checkout QRIS, bot Telegram, Mini App tanpa
pembayaran). Menunggu persetujuan/revisi Alfi sebelum kode dibangun.

### Revisi angka 26 Des 2026 malam — Rp2.000 = 4 video

Alfi merevisi patokan harga demi keamanan kapasitas/token Muse:
**Rp2.000 cukup untuk 4 video, setara Rp500 per video** dengan hasil dan
kualitas yang dijaga. Angka 10 video per Rp2.000 di revisi sebelumnya
digantikan angka ini.

- Paket Coba: Rp2.000 = 1M token = 4 video, sekali per akun.
- Tarif Studio: 250 token/detik kerja aktif, minimum 250 ribu token/job,
  cap 500 ribu token/job. Job normal ±10 menit kena minimum 250 ribu;
  job di atas ±16 menit membayar lebih sesuai timer.
- Paket linear tanpa diskon besar: Kreator Rp10.000 = 5M token (20 video),
  Studio Rp25.000 = 12,5M token (50 video). Harga per video tetap Rp500.
- Kapasitas: satu paket coba = 4 video = ±40 menit kerja Muse untuk
  Rp2.000; sepuluh pembeli = 40 video = ±6,7 jam untuk Rp20.000.
  Gerbang antrean 10 job tetap berlaku.
- Mockup `mockup-klien-token-afistore.html` diperbarui ke angka ini
  (sisa saldo contoh 750 ribu token = 3 video lagi).
