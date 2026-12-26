# Plan Engine Downloader Aiverse

Status: mockup tab Downloader disetujui Alfi 27 Des 2026 dini hari WIB.
Spike fase 0 dijalankan 27 Des 2026 pagi atas pilihan Alfi: YouTube dan
TikTok terbukti jalan di VM, Instagram belum terbukti (timeout). Detail:
`~/workspace/aiverse-downloader-worker/spike/HASIL-SPIKE.md`. Engine
produksi belum dibangun.

Mockup: `mockup-downloader.html` (tab ketiga di samping Katalog dan Studio;
YouTube/TikTok/Instagram, tempel link, skeleton, thumbnail, Video/Audio,
format berjenjang, progress, sukses Kirim ke Chat/Simpan File, riwayat).

## Kesimpulan rekomendasi

Jalur tercepat dan Rp0: **worker script yt-dlp di VM Muse** untuk beta
admin, memakai pola antrean Upstash + watcher yang sudah terbukti di Studio.
Bedanya penting: worker downloader adalah **script deterministik**, bukan
agen AI per job, jadi tidak menghabiskan token Muse dan tidak ikut antre
dengan produksi Studio.

Kalau nanti ramai atau VM Muse jadi leher botol, worker yang sama dipindah
ke Oracle Cloud Always Free atau Fly.io tanpa mengubah Mini App.

## Kenapa bukan Vercel langsung

Aiverse sekarang webhook + Mini App di Vercel, antrean/index di Upstash.
Vercel cocok untuk UI, validasi initData, dan antrean, tetapi bukan untuk
mengunduh/menggabungkan video:

- Function Hobby maksimum 300 detik, 1 vCPU, payload request/response
  4,5 MB, kuota Active CPU 4 jam/bulan dan transfer 100 GB/bulan.
- yt-dlp butuh ffmpeg/ffprobe untuk menggabungkan video+audio dan konversi
  audio, plus JavaScript runtime (Deno direkomendasikan) dan yt-dlp-ejs
  untuk dukungan YouTube penuh.
- File hasil puluhan MB tidak boleh lewat response function; bandwidth dan
  CPU akan cepat habis.

Jadi Vercel tetap otaknya, worker terpisah ototnya.

## Pilihan engine

### A. Worker yt-dlp di VM Muse — rekomendasi fase 1

Kelebihan:
- Rp0, tidak ada akun/hosting baru.
- ffmpeg 9.1 dan ffprobe sudah ada di VM; tinggal pasang yt-dlp + Deno
  terisolasi di workspace (belum terpasang saat plan ini ditulis).
- Metadata lengkap: judul, thumbnail, durasi, daftar format dan perkiraan
  ukuran, persis kebutuhan mockup.
- Antrean Upstash, watcher 1 menit, claim anti-dobel, dan pola status job
  sudah terbukti di Aiverse Studio.
- Hasil <=48 MB diupload worker langsung ke Telegram Bot API, lalu
  `file_id` disimpan sebagai cache. Link+format yang sama berikutnya
  terkirim instan tanpa unduh ulang.

Kekurangan/risiko:
- IP datacenter sering kena pemeriksaan bot YouTube/Instagram. Ini risiko
  terbesar dan harus dibuktikan lewat spike tes, bukan diasumsikan.
- VM Muse bisa diganti deployment; worker harus bisa pulih sendiri
  (service/hook terdaftar ulang, job tetap aman di Upstash).
- Satu worker = satu unduhan aktif; cukup untuk admin/beta kecil, antre
  untuk pengguna banyak.
- Worker butuh token bot untuk upload hasil. Token disimpan hanya di env
  file VM izin 600, tidak di repo, tidak di backup, tidak lewat chat.

### B. Cobalt self-host di Fly.io — cadangan selalu-nyala

- Cobalt mendukung YouTube, TikTok, Instagram, kualitas video, dan audio
  MP3; API publik resminya tidak boleh dipakai proyek lain, harus host
  instance sendiri.
- Fly.io shared-cpu-1x 512 MB sekitar $3,69/bulan di region termurah,
  belum bandwidth; region dekat Indonesia bisa lebih mahal.
- Kekurangan untuk mockup kita: cobalt memberi hasil akhir/tunnel, bukan
  daftar format + ukuran selengkap yt-dlp, jadi probe metadata tetap perlu
  mesin lain. Lisensi AGPL-3.0 bila kode diubah dan disajikan.
- IP datacenter tetap bisa kena pemeriksaan bot; sebagian layanan butuh
  cookies sesi.

### C. Worker yt-dlp di Oracle Cloud Always Free — target jangka panjang

- Ampere A1 Always Free sekarang 2 OCPU + 12 GB RAM, storage 200 GB,
  outbound 10 TB/bulan. Jauh lebih lega dari kebutuhan downloader beta.
- Rp0 bila akun lolos verifikasi dan kapasitas region tersedia; signup
  biasanya butuh kartu verifikasi, instance idle bisa direklamasi, dan
  batas gratis bisa berubah.
- Setup lebih panjang: SSH hardening, Docker/systemd, HTTPS, firewall,
  update yt-dlp berkala. Cocok setelah fitur terbukti dipakai.

### D. API downloader pihak ketiga — tidak direkomendasikan sebagai fondasi

Cepat untuk demo, tetapi rapuh, kualitas/metadata tidak konsisten, link
pengguna lewat server orang, biaya per unduhan, dan bisa mati kapan saja.
Hanya layak jadi fallback sementara bila Alfi memerintahkan.

## Arsitektur fase 1 (v0.5.0 beta admin)

```text
Mini App tab Downloader
  -> POST /api/download action=probe   (validasi initData + admin)
  -> Vercel membuat job probe di Upstash, status: antre
  -> watcher/worker VM mengambil job
  -> yt-dlp -J --no-playlist mengambil metadata + format
  -> hasil probe ditulis ke Upstash
  -> Mini App polling status, menampilkan thumbnail + format asli
  -> pengguna memilih format, POST action=download
  -> worker yt-dlp mengunduh format terpilih + ffmpeg merge/convert
  -> progress ditulis ke Upstash (throttle ±2 detik)
  -> file <=48 MB diupload ke Telegram, file_id masuk cache
  -> bot mengirim file ke chat pengguna, job selesai, file lokal dihapus
```

Komponen baru:
1. `api/download.js` — endpoint Mini App: probe, download, status, history.
   Semua aksi memvalidasi initData seperti katalog; fase 1 khusus admin.
2. `lib/miniapp-page.js` — tab Downloader dari mockup yang disetujui,
   disambungkan ke API asli (bukan data contoh).
3. Upstash keys:
   - `aiverse:dl:jobs` hash job (owner, url ternormalisasi, platform,
     videoId, format, status, progress, error, createdAt).
   - `aiverse:dl:cache` hash kunci `platform:videoId:format` -> file_id,
     ukuran, judul. Cache membuat unduhan ulang instan dan hemat bandwidth.
   - `aiverse:dl:history:<userId>` riwayat terakhir pengguna.
4. Worker script di VM (mis. `~/workspace/aiverse-downloader-worker/`):
   polling/sinyal antrean, claim anti-dobel, jalankan yt-dlp sebagai
   subprocess dengan timeout, parse progress, upload Telegram, cleanup.
   Dijalankan sebagai service persisten dengan pemulihan sesudah VM diganti,
   mengikuti pola hook Studio.
5. Env baru: `DOWNLOADER_WORKER_SECRET` di Vercel + VM (dibuat Alfi,
   tidak lewat chat). Token bot di VM hanya bila jalur upload langsung
   dipilih; alternatifnya worker mengupload ke channel privat lalu bot
   meneruskan file_id, tetapi itu menambah langkah browser/MTProto.

## Batas fase 1 yang disengaja

- Khusus admin dulu. Beta undangan menyusul setelah stabil.
- Platform: YouTube (video/Shorts/Music), TikTok, Instagram Reels publik.
- Durasi maksimum 15 menit, satu job aktif per pengguna, antrean maks 10.
- Video: 360p/480p/720p; 1080p hanya bila perkiraan hasil <=48 MB.
  Audio: MP3 dan M4A.
- Bot Telegram hanya bisa upload file sampai 50 MB (20 MB bila Telegram
  yang mengambil dari URL), jadi target aman kita 48 MB. Di atas itu
  pengguna diarahkan turun kualitas. Link unduh sementara untuk file besar
  adalah fase terpisah (butuh object storage), bukan fase 1.
- Tanpa playlist, tanpa live yang sedang berjalan, tanpa konten privat,
  berbayar, age-restricted, atau DRM. Tidak memakai cookies akun utama
  Alfi untuk melewati pemeriksaan bot.
- Rate limit per pengguna dan batas harian; URL hanya domain platform yang
  didukung (allowlist), bukan URL bebas, untuk mencegah SSRF/abuse.
- File lokal dihapus sesudah terkirim/gagal; cap folder kerja worker.
- yt-dlp diperbarui berkala karena extractor sering berubah; kegagalan
  platform dicatat per platform supaya jelas mana yang rusak.

## Fase 0: spike pembuktian (sebelum bangun v0.5.0)

Satu sesi tes kecil, belum menyentuh bot live:
1. Pasang yt-dlp + Deno terisolasi di VM, catat versi.
2. Tes probe + unduh 720p/MP3 dari 1 video YouTube milik sendiri atau
   Creative Commons, 1 TikTok publik, 1 Reels publik.
3. Ukur: berhasil/gagal, kena pemeriksaan bot atau tidak, waktu, ukuran,
   kualitas hasil, watermark TikTok.
4. Putuskan dari bukti: lanjut worker VM, atau pindah Oracle/Fly, atau
   batasi platform yang terbukti jalan saja.

## Fase berikutnya

- Fase 2 beta undangan: kuota harian per pengguna, prioritas admin,
  halaman riwayat asli, laporan gagal yang jujur per platform.
- Fase 3 skala: pindah worker ke Oracle Always Free (Rp0, lega) atau
  Fly.io (berbayar kecil, selalu nyala); tambah link sementara file besar
  bila memang dibutuhkan; pertimbangkan Local Bot API Server hanya bila
  kebutuhan >50 MB terbukti nyata.
- Monetisasi: jangan menjual akses unduhan konten berhak cipta sebagai
  Premium tanpa peninjauan risiko. Downloader aman diposisikan untuk
  konten milik sendiri/berizin/Creative Commons, dengan disclaimer di UI.
  Vercel Hobby juga non-komersial, jadi penjualan nyata tetap butuh
  pemberesan hosting seperti rencana Aiverse lain.

## Sumber yang dicek 27 Des 2026

- yt-dlp dependencies: ffmpeg/ffprobe untuk merge, yt-dlp-ejs + JS runtime
  untuk YouTube penuh.
- Cobalt API docs: instance hosted tidak untuk proyek lain, host sendiri.
- Telegram Bot API: upload bot maksimum 50 MB, URL fetch 20 MB.
- Vercel Hobby: function 300 detik, payload 4,5 MB, transfer 100 GB.
- Fly.io pricing: shared-cpu-1x 512 MB $3,69/bulan region termurah.
- Oracle Always Free: A1 2 OCPU/12 GB, storage 200 GB, outbound 10 TB.
