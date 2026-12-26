# Otomasi Aiverse Studio — Fase 1

Dibangun 25 Desember 2026 atas perintah Alfi: "Bangun otomasi Studio dulu".
Keluhan yang dibereskan: Alfi tidak perlu lagi lapor ID job manual ke Muse,
dan hasil tidak lagi di-push manual tanpa pemicu.

## Alur baru

```text
Alfi upload rekaman + caption ke channel privat Aiverse Studio Storage
→ bot @AiversecBot mencatat job (status antrean) di Upstash
→ hook watcher aiverse-studio-watcher mengecek sinyal tiap 1 menit
→ job baru/revisi terdeteksi → agen worker bangun otomatis
→ worker claim job (anti-dobel) di ~/workspace/aiverse-studio-worker
→ worker unduh rekaman lewat Telegram Web (hanya channel Studio)
→ produksi Short: bedah, naskah, voice vyoker-voice-normal, subtitle,
  thumbnail, judul/deskripsi
→ worker upload hasil balik ke channel Studio, caption:
    Hasil: job-xxxx
    Judul Hasil: <judul>
→ bot mengubah job jadi preview dan mengirim video ke Alfi
  dengan tombol Setujui / Revisi
→ Alfi ketuk Setujui (status disetujui, hasil di-hold) atau Revisi
  (status revisi, watcher membangunkan worker lagi)
→ Alfi menulis perintah jadwal ke bot, mis. "Jadwal hari selasa jam 11
  pagi di 3 platform" → bot (v0.3.3) mengenalinya sebelum chat AI,
  menyimpan scheduleAt + platforms, status job jadi jadwal, dan membalas
  konfirmasi tree pendek
→ sinyal mengekspos job jadwal → watcher membangunkan worker penjadwalan
→ worker claim-jadwal (anti-dobel), cek daftar terjadwal tiap platform,
  jadwalkan YouTube/TikTok/Threads sesuai scheduleAt + platforms,
  verifikasi status terjadwal, lalu set state lokal terjadwal
→ tidak ada auto-publish; penjadwalan hanya dari perintah eksplisit Alfi,
  rata 11.00 WIB, satu konten per hari.
```

## Komponen

- **Aiverse v0.3.3** (commit `ef95988`): endpoint sinyal publik
  `GET /api/studio-signal` hanya berisi ID job antrean/revisi, ID +
  scheduleAt + platforms job `jadwal`, dan hitungan status, tanpa
  judul/fileId/caption. Status `preview`, `disetujui`, `revisi`, `jadwal`;
  hasil balik masuk preview bertombol Setujui/Revisi, perintah jadwal
  bahasa biasa admin dikenali sebelum chat AI generik. 35 tes lokal
  lulus, live terverifikasi.
- **Hook `aiverse-studio-watcher`**: polling 60 detik ke sinyal, diff
  melawan state worker lokal, wake agen worker hanya bila ada job baru,
  revisi, atau jadwal yang belum terjadwal lokal. Tanpa secret di detektor. Job lama (4 job selesai saat
  pemasangan) tidak pernah muncul di sinyal antrean, jadi baseline aman
  tanpa perlu menandai ulang; state worker mulai kosong.
- **Worker state** `~/workspace/aiverse-studio-worker/worker-state.mjs`:
  claim atomik anti-dobel (lockfile), status
  diklaim → produksi → preview → menunggu-setujui → disetujui/selesai,
  penjadwalan memakai claim-jadwal → terjadwal anti-dobel, gagal boleh retry maks 3x, revisi boleh claim lagi. 38 tes mock lulus
  termasuk claim konkuren dua proses.

## Aturan produksi yang wajib dipegang worker

- Hanya buka channel Aiverse Studio Storage di Telegram Web; jangan baca
  chat lain, jangan logout sesi QR Alfi.
- Identitas game/misi dari caption rekaman + isi rekaman; verifikasi
  sebelum produksi (pelajaran kasus Pestbound/Rot & Rivets).
- Suara konten pribadi Alfi hanya preset `~/workspace/vyoker-voice-normal.md`. Untuk Aiverse Studio general/universal (pengguna/klien umum) ada dua preset final yang dikunci Alfi 26 Des 2026: `~/workspace/cowo-universal.md` dan `~/workspace/cewe-universal.md`, keduanya pria/wanita Indonesia hangat-ceria kecepatan 100, netral tanpa identitas Vyoker. Pilihan cowo/cewe mengikuti permintaan pengguna job; jangan memakai suara Vyoker normal untuk klien umum.
- Sinkron voice-video (koreksi Alfi 26 Des 2026, untuk video berikutnya; yang sudah diedit/dijadwalkan dibiarkan): naskah ditulis per beat (1 beat = 1 adegan = 1-2 kalimat, beat baru tepat saat benda/tempat/aksi baru disebut), TTS dirender per beat, lalu wajib jalankan `~/workspace/custom-skills/gameplay_short_pipeline/scripts/beat_sync.py` dan potong video mengikuti `timeline.json`-nya. Dilarang render naskah utuh satu panggilan, memotong video durasi tetap menebak-nebak, dan timing subtitle dari jumlah karakter. Adegan boleh dilambatkan sampai 0,75x; suara tidak boleh ditarik/dipercepat/di-pitch-shift.
- Hasil di-hold sebagai preview; jangan jadwalkan/publish platform apa pun
  tanpa persetujuan eksplisit Alfi.
- Sesudah tayang + hasil balik: hapus rekaman mentah/duplikat di VM,
  simpan video final, thumbnail, naskah, judul/deskripsi.
- Gagal produksi: catat error di state worker (`set <id> gagal <alasan>`),
  retry otomatis maks 3x lewat claim berikutnya, lalu berhenti dan lapor.

## Aturan penjadwalan platform

- Cek dulu daftar terjadwal tiap platform agar tidak dobel; jangan
  publish sekarang, hanya jadwalkan pada scheduleAt (WIB).
- YouTube @Vyoker: audiens bukan anak-anak, pengungkapan AI Ya, tag
  relevan game saja (tanpa Live/Livestreaming/Streamer), thumbnail
  custom bila ada, verifikasi Dijadwalkan + tanggal/jam.
- TikTok @vyoker.mp4: hashtag ditulis satu per satu sampai daftar saran
  muncul lalu dipilih dari daftar itu, label konten AI menyala, cover
  terpasang, verifikasi terjadwal GMT+7.
- Threads @mochalfim: topik Gaming Threads di atas caption, TANPA label
  Konten AI (label AI menonaktifkan tombol Jadwalkan) dan tanpa tulisan
  narasi suara AI, verifikasi di daftar terjadwal.
- Sesudah ketiganya terverifikasi: `set <id> terjadwal <ringkasan>`.
  Bila satu platform gagal, laporkan persis platform mana; jangan klaim
  semuanya beres dan jangan set terjadwal.

## Yang masih manual (sengaja)

- Persetujuan tayang oleh Alfi (tombol Setujui/Revisi).
- Catatan revisi: bot meminta catatan di chat; worker membaca catatan dari
  chat Alfi. Bila tidak ada catatan, worker bertanya dulu sebelum produksi
  ulang.
- Penjadwalan platform dikerjakan worker Muse lewat browser akun Alfi
  sesudah perintah jadwal; bila browser tidak tersedia, worker melapor
  blocker dan tidak mengklaim terjadwal.

## Batas keandalan fase 1

- Jembatan file masih Telegram Web sesi QR Alfi: terbukti untuk unduh
  228 MB dan upload hasil, tapi rapuh bila sesi kedaluwarsa/logout atau
  tampilan Telegram Web berubah. Worker wajib lapor jujur bila sesi mati,
  bukan mengarang hasil.
- Polling 1 menit: job baru/jadwal terdeteksi paling lambat sekitar
  1 menit, bukan real-time. Cek sinyal diam-diam, bukan pesan Telegram;
  job yang sama hanya membangunkan worker sekali per 2 jam.
- Produksi tetap dikerjakan agen Muse, bukan pipeline ffmpeg/TTS mandiri;
  kualitas narasi/edit mengikuti SOP di atas.

## Fase 2 (butuh setup Alfi, token tidak lewat chat)

Opsi jembatan MTProto agar unduh/upload file besar tidak bergantung
Telegram Web:

1. Bot worker terpisah (mis. @AiverseWorkerBot) jadi admin channel Studio,
   login MTProto memakai token bot itu + api_id/api_hash dari
   my.telegram.org yang Alfi isi sendiri di env/secret store VM.
2. Atau local Bot API server untuk bot worker (unduh/upload sampai 2 GB),
   juga butuh api_id/api_hash.
3. Sesudah jembatan terbukti, Telegram Web pensiun; watcher + claim +
   gerbang preview fase 1 tetap dipakai apa adanya.

Jangan minta token/api_id/api_hash lewat chat; Alfi memasukkannya sendiri
lewat jalur secret yang disepakati saat fase 2 dimulai.


## Job klien beta (v0.4.0)

- Job dengan `ownerId` adalah job klien beta; tanpa `ownerId` job admin
  Alfi seperti biasa. Sinyal publik tetap hanya ID job, detail pemilik
  dibaca worker lewat API worker ber-secret (`action: get/list`).
- Saat mulai mengerjakan job klien, worker wajib update status ke
  `dibedah` lewat API worker: itu yang menyalakan timer token klien
  (250 token/detik, minimum 250 ribu, cap 500 ribu per job). Timer
  berhenti saat hasil balik masuk preview atau status `gagal`.
- Suara job klien hanya preset universal sesuai `voice` job:
  `cowo` = `~/workspace/cowo-universal.md`,
  `cewe` = `~/workspace/cewe-universal.md`. Jangan memakai
  vyoker-voice-normal untuk klien.
- Hasil balik tetap caption `Hasil: job-xxxx` + `Judul Hasil: ...`;
  bot mengirim preview bertombol Setujui/Revisi ke pemilik job dan
  memotong token saat klien menyetujui. Job klien tidak pernah
  dijadwalkan ke platform Alfi; hasil final untuk diupload klien sendiri.
- Catatan revisi klien ada di `revisionNote` job. Produksi ulang revisi
  juga diawali update status `dibedah` agar timer lanjut terhitung.
- Job klien yang gagal total wajib diupdate status `gagal` lewat API
  worker supaya hold token kembali penuh ke klien, bukan dibiarkan
  menggantung di antrean.
