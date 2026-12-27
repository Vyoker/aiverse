// Mode Modder Aiverse v0.6.3 — helper murni bedah APK beta admin.
// Bot Telegram hanya bisa mengunduh file sampai 20 MB (getFile), jadi
// APK yang lebih besar ditolak dengan penjelasan, bukan gagal diam-diam.
export const MODDER_MAX_APK_BYTES = 20 * 1024 * 1024;
export const MODDER_MAX_RESULT_BYTES = 48 * 1024 * 1024;
export const MODDER_QUEUE_MAX = 5;

export const MODDER_OPTIONS = [
  { id: "laporan", label: "Laporan lengkap", needsDetail: false,
    task: "Kirim laporan bedah lengkap sebagai file Markdown" },
  { id: "aset", label: "Ekstrak aset", needsDetail: false,
    task: "Ekstrak aset gambar/suara dari APK dan kirim sebagai ZIP" },
  { id: "string", label: "Cari string/URL", needsDetail: false, detailHint: "kata atau URL yang dicari",
    task: "Cari string atau URL yang diminta di dalam APK" },
  { id: "class", label: "Bedah class/fungsi", needsDetail: false, detailHint: "nama class/fungsi target",
    task: "Bedah class atau fungsi yang diminta lebih dalam" },
  { id: "banding", label: "Bandingkan versi", needsDetail: true,
    task: "Bandingkan APK ini dengan versi lain yang disebut pengguna" },
  { id: "selesai", label: "Selesai + hapus file", needsDetail: false,
    task: "Tutup job dan hapus file kerja di VM" },
];

export function modderOption(id) {
  return MODDER_OPTIONS.find((o) => o.id === id) || null;
}

export function isApkFile(file) {
  if (!file || file.kind !== "document") return false;
  const name = String(file.fileName || "").toLowerCase();
  const mime = String(file.mimeType || "").toLowerCase();
  return name.endsWith(".apk") || name.endsWith(".apkm")
    || name.endsWith(".xapk") || name.endsWith(".apks")
    || mime === "application/vnd.android.package-archive";
}

// Bentuk aman job Modder untuk worker: tanpa fileId Telegram.
export function publicModderJob(job) {
  if (!job) return null;
  const { fileId, ...rest } = job;
  return rest;
}
