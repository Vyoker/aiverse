// Aiverse — Assistant Intelligent Multiverse
// Bot Telegram modular: downloader dari gudang channel sendiri, chat AI
// gratis, Mini App katalog, Studio produksi konten, dan Downloader
// YouTube/TikTok beta admin (v0.5.1), dan Mode Modder bedah APK
// beta admin (v0.6.0).
// Tanpa dependency eksternal (Node 18+).

import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  DL_MAX_BYTES, DL_MAX_DURATION_SEC, DL_PLATFORM_LABEL, DL_QUEUE_MAX,
  dlCacheKey, findDlFormat, normalizeProbe, parseMediaUrl, publicDlJob,
} from "./downloader.js";
import {
  MODDER_MAX_APK_BYTES, MODDER_MAX_RESULT_BYTES, MODDER_OPTIONS,
  MODDER_QUEUE_MAX, isApkFile, modderOption, publicModderJob,
} from "./modder.js";

export const VERSION = "0.6.9";
export const DEFAULT_MINIAPP_URL = "https://aiverse-six.vercel.app/api/app";

const FILES_KEY = "aiverse:files";
const STUDIO_JOBS_KEY = "aiverse:studio:jobs";
const USERS_KEY = "aiverse:users";
const LEDGER_KEY = "aiverse:ledger";
const DL_JOBS_KEY = "aiverse:dl:jobs";
const DL_CACHE_KEY = "aiverse:dl:cache";
const MODDER_JOBS_KEY = "aiverse:modder:jobs";
const VPLAY_TOPUPS_KEY = "vplaystore:topups";
// Topup saldo Vplaystore (keputusan Alfi 29 Des 2026): nominal tetap,
// promo top up pertama bonus 25% dihitung server, bukan dipercaya dari APK.
export const VPLAY_TOPUP_AMOUNTS = [3000, 5000, 10000];
// Token Studio klien (keputusan Alfi 26 Des 2026): Rp500 per video.
// Paket coba Rp2.000 = 1M token = 4 video; 1 video normal 250 ribu token.
export const TOKEN_RATE_PER_SEC = 250;
export const TOKEN_MIN_JOB = 250000;
export const TOKEN_CAP_JOB = 500000;
export const TOKEN_HOLD_JOB = 250000;
export const STUDIO_QUEUE_MAX = 10;
export const CLIENT_MAX_DURATION_SEC = 600;
export const CLIENT_MAX_SIZE = 1024 * 1024 * 1024;
export const STUDIO_STATUSES = [
  "antrean", "dibedah", "naskah", "voice", "editing",
  "preview", "disetujui", "revisi", "jadwal", "selesai", "gagal",
];
const HIST_PREFIX = "aiverse:hist:";
const MAX_RESULTS = 8;
// AI gratis (Kilo) teruji lambat 15-51 detik, jadi timeout harus longgar.
// Webhook Vercel diberi maxDuration 60 di vercel.json.
const AI_TIMEOUT_MS = 50000;

// ---------- util ----------

export function formatSize(bytes) {
  if (!bytes || bytes <= 0) return "-";
  const units = ["B", "KB", "MB", "GB"];
  let n = bytes;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n >= 100 ? 0 : 2).replace(".", ",")} ${units[i]}`;
}

export function formatDuration(sec) {
  if (!sec) return null;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (x) => String(x).padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function normalize(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Jawaban AI memakai markdown ringan; ubah ke HTML Telegram supaya
// **tebal** dan `kode` tampil rapi, bukan bintang mentah.
export function mdToHtml(text) {
  return escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function cleanTitle(raw) {
  return String(raw || "")
    .replace(/\.(mp4|mkv|avi|mov|webm|mp3|flac|wav|ogg|m4a|zip|rar|7z|pdf|apk)$/i, "")
    .replace(/[._]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ---------- kategori katalog ----------

export const CATEGORIES = ["Film", "Anime", "Musik", "Dokumen", "APK"];

const CATEGORY_ALIASES = {
  film: "Film", movie: "Film", movies: "Film", video: "Film",
  anime: "Anime", kartun: "Anime", donghua: "Anime",
  musik: "Musik", music: "Musik", lagu: "Musik", audio: "Musik", mp3: "Musik",
  dokumen: "Dokumen", document: "Dokumen", doc: "Dokumen", pdf: "Dokumen",
  buku: "Dokumen", ebook: "Dokumen", file: "Dokumen",
  apk: "APK", aplikasi: "APK", app: "APK", android: "APK",
};

export function normalizeCategory(raw) {
  const key = normalize(raw).replace(/ /g, "");
  if (!key) return null;
  if (CATEGORY_ALIASES[key]) return CATEGORY_ALIASES[key];
  const text = String(raw).trim().slice(0, 24);
  return text ? text[0].toUpperCase() + text.slice(1) : null;
}

// Tebak kategori dari kind/ekstensi/judul/caption. Caption "Kategori: X"
// selalu menang. Dipakai saat mengindeks file baru dan saat menyajikan
// file lama yang belum punya kategori tersimpan.
export function guessCategory(file) {
  const caption = String(file?.caption || "");
  const fromCaption = caption.match(/kategori\s*:\s*([^\n]+)/i);
  if (fromCaption) {
    const cat = normalizeCategory(fromCaption[1]);
    if (cat) return cat;
  }
  if (file?.category) {
    const cat = normalizeCategory(file.category);
    if (cat) return cat;
  }
  const name = String(file?.fileName || "").toLowerCase();
  const ext = (name.match(/\.([a-z0-9]+)$/) || [])[1] || "";
  const hay = normalize([file?.title, file?.fileName, caption].filter(Boolean).join(" "));
  if (ext === "apk" || file?.mimeType === "application/vnd.android.package-archive") return "APK";
  if (file?.kind === "audio" || file?.kind === "voice"
    || ["mp3", "flac", "wav", "ogg", "m4a", "aac", "opus"].includes(ext)
    || String(file?.mimeType || "").startsWith("audio/")) return "Musik";
  const isVideo = file?.kind === "video" || file?.kind === "animation"
    || ["mp4", "mkv", "avi", "mov", "webm", "m4v"].includes(ext)
    || String(file?.mimeType || "").startsWith("video/");
  if (isVideo) {
    if (/\banime\b|\bdonghua\b|\bepisode\b|\bseason\b|\bs\d{1,2} ?e\d{1,3}\b|\beps? ?\d+\b/.test(hay)) return "Anime";
    return "Film";
  }
  return "Dokumen";
}

// ---------- validasi initData Mini App ----------

// Validasi initData Telegram WebApp di server: HMAC dengan kunci turunan
// "WebAppData", perbandingan timing-safe, dan cek umur auth_date.
// Mengembalikan objek user Telegram bila sah, null bila tidak.
export function validateInitData(initData, botToken, { now = Date.now(), maxAgeSec = 86400 } = {}) {
  if (!initData || !botToken || typeof initData !== "string") return null;
  let params;
  try { params = new URLSearchParams(initData); } catch { return null; }
  const hash = params.get("hash") || "";
  if (!/^[0-9a-f]{64}$/i.test(hash)) return null;
  const pairs = [];
  for (const [key, value] of params.entries()) {
    if (key !== "hash") pairs.push(`${key}=${value}`);
  }
  if (!pairs.length) return null;
  pairs.sort();
  const secret = createHmac("sha256", "WebAppData").update(botToken).digest();
  const expected = createHmac("sha256", secret).update(pairs.join("\n")).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(hash.toLowerCase(), "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const authDate = Number(params.get("auth_date") || 0);
  const nowSec = Math.floor(now / 1000);
  if (!authDate || nowSec - authDate > maxAgeSec || authDate - nowSec > 300) return null;
  try {
    const user = JSON.parse(params.get("user") || "null");
    if (!user || !Number.isFinite(Number(user.id))) return null;
    return user;
  } catch { return null; }
}

// ---------- tanda tangan URL poster ----------

// Poster thumbnail dilayani proxy /api/thumb dengan tanda tangan berumur
// pendek, supaya URL poster tidak pernah mengandung token bot.
export function signThumb(fileId, exp, botToken) {
  return createHmac("sha256", String(botToken || ""))
    .update(`thumb:${fileId}:${exp}`)
    .digest("hex")
    .slice(0, 32);
}

export function verifyThumb(fileId, exp, sig, botToken, { now = Date.now() } = {}) {
  const expNum = Number(exp);
  if (!fileId || !sig || !Number.isFinite(expNum)) return false;
  const nowSec = Math.floor(now / 1000);
  if (expNum < nowSec || expNum - nowSec > 3900) return false;
  const expected = signThumb(fileId, expNum, botToken);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(sig), "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------- ekstraksi file dari pesan Telegram ----------

export function extractFile(message) {
  if (!message) return null;
  const caption = message.caption || "";
  let kind = null;
  let media = null;

  if (message.document) { kind = "document"; media = message.document; }
  else if (message.video) { kind = "video"; media = message.video; }
  else if (message.audio) { kind = "audio"; media = message.audio; }
  else if (message.animation) { kind = "animation"; media = message.animation; }
  else if (message.voice) { kind = "voice"; media = message.voice; }
  else if (Array.isArray(message.photo) && message.photo.length) {
    kind = "photo";
    media = message.photo[message.photo.length - 1];
  }
  if (!media || !media.file_id) return null;

  const firstLine = caption.split("\n").map((s) => s.trim()).find(Boolean) || "";
  const titleFromCaption = firstLine.replace(/^title\s*:\s*/i, "");
  const title = cleanTitle(titleFromCaption || media.file_name || media.title || "Tanpa judul");

  const qualityMatch = caption.match(/quality\s*:\s*([0-9]{3,4}p?|4k)/i)
    || title.match(/\b(360|480|540|720|1080|1440|2160)p?\b/i)
    || (media.height ? [null, String(media.height)] : null);
  const quality = qualityMatch ? String(qualityMatch[1]).replace(/p$/i, "") : null;

  const id = createHash("sha1")
    .update(media.file_unique_id || media.file_id)
    .digest("hex")
    .slice(0, 12);

  // Thumbnail poster untuk katalog Mini App: video/dokumen/animasi/audio
  // membawa thumbnail sendiri; foto memakai ukuran terkecilnya.
  const thumbFileId = media.thumbnail?.file_id
    || media.thumb?.file_id
    || (kind === "photo" ? message.photo[0]?.file_id : null)
    || null;

  const file = {
    id,
    kind,
    fileId: media.file_id,
    fileUniqueId: media.file_unique_id || null,
    thumbFileId,
    title,
    fileName: media.file_name || null,
    mimeType: media.mime_type || null,
    size: media.file_size || null,
    quality,
    width: media.width || null,
    height: media.height || null,
    duration: media.duration || null,
    caption: caption || null,
    sourceChatId: message.chat?.id ?? null,
    sourceMessageId: message.message_id ?? null,
    indexedAt: new Date().toISOString(),
  };
  file.category = guessCategory(file);
  return file;
}

export function searchFiles(files, query) {
  const q = normalize(query);
  if (!q) return [];
  const tokens = q.split(" ").filter(Boolean);
  const scored = [];
  for (const file of files) {
    const hay = normalize(
      [file.title, file.fileName, file.quality, file.caption].filter(Boolean).join(" "),
    );
    let score = 0;
    if (hay === q) score += 100;
    if (hay.includes(q)) score += 40;
    for (const token of tokens) {
      if (hay.split(" ").includes(token)) score += 10;
      else if (hay.includes(token)) score += 4;
    }
    // Semua kata penting harus ketemu supaya hasil tidak ngawur.
    const matched = tokens.filter((t) => hay.includes(t)).length;
    if (matched === tokens.length) score += 15;
    else if (tokens.length > 1 && matched < Math.ceil(tokens.length / 2)) score = 0;
    if (score > 0) scored.push({ file, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || String(b.file.indexedAt).localeCompare(String(a.file.indexedAt)))
    .slice(0, MAX_RESULTS)
    .map((s) => s.file);
}

// Maksud bahasa biasa: "carikan avengers endgame 480", "download ...", dst.
// Pertanyaan tentang fitur dijawab bot sendiri, bukan model AI gratis:
// model bisa kudet dan melewatkan Studio/Mini App seperti kejadian
// 26 Des 2026, padahal daftar fiturnya sudah pasti.
export function parseFeatureIntent(text) {
  const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return false;
  const asksFeature = /\b(fitur|kemampuan|menu|perintah|command)\b/.test(t)
    && /\b(apa|aja|saja|tersedia|punya|bisa|daftar|sebutkan|jelaskan)\b/.test(t);
  const asksAbility = /\b(kamu|aiverse|bot ini)\b.*\b(bisa|dapat|mampu)\b.*\b(apa|ngapain|melakukan)\b/.test(t)
    || /\b(bisa|dapat|mampu) (apa|ngapain)\b.*\b(kamu|aiverse|bot ini)\b/.test(t);
  return asksFeature || asksAbility;
}

export function parseSearchIntent(text) {
  const m = String(text || "").trim().match(
    /^(?:tolong\s+)?(?:carikan|cari|download|unduh|kirimkan|kirim|minta)\s+(?:file\s+|film\s+)?(.+)$/i,
  );
  return m ? m[1].trim() : null;
}

// ---------- Studio: perintah jadwal bahasa biasa ----------
// Contoh: "Jadwal hari selasa jam 11 pagi di 3 platform",
// "jadwalkan besok jam 19 malam di youtube dan tiktok",
// "jadwal 29 desember 2026 jam 11.00 semua platform".
// Semua waktu dihitung dalam WIB (UTC+7, tanpa DST).
const SCHEDULE_DAYS = {
  minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, sabtu: 6,
};
const SCHEDULE_MONTHS = {
  januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
  juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11,
};
export const SCHEDULE_PLATFORMS = ["youtube", "tiktok", "threads"];
const PLATFORM_LABELS = { youtube: "YouTube", tiktok: "TikTok", threads: "Threads" };
const DAY_LABELS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTH_LABELS = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

export function formatScheduleWib(iso) {
  const wib = new Date(new Date(iso).getTime() + 7 * 3600 * 1000);
  const pad = (x) => String(x).padStart(2, "0");
  return `${DAY_LABELS[wib.getUTCDay()]}, ${wib.getUTCDate()} ${MONTH_LABELS[wib.getUTCMonth()]} ${wib.getUTCFullYear()} pukul ${pad(wib.getUTCHours())}.${pad(wib.getUTCMinutes())} WIB`;
}

export function parseScheduleIntent(text, now = new Date()) {
  const raw = String(text || "").trim();
  const norm = ` ${normalize(raw)} `;
  if (!/\b(jadwal|jadwalkan|jadwalin|tayangkan|tayang)\b/.test(norm)) return null;

  // Platform: sebutan eksplisit, atau 3/semua platform = ketiganya.
  let platforms = [];
  if (/\b(3|tiga|semua|ketiga)\s+platform\b/.test(norm) || /\bsemua platform\b/.test(norm)) {
    platforms = [...SCHEDULE_PLATFORMS];
  } else {
    if (/\b(youtube|yt)\b/.test(norm)) platforms.push("youtube");
    if (/\b(tiktok|tt)\b/.test(norm)) platforms.push("tiktok");
    if (/\bthreads\b/.test(norm)) platforms.push("threads");
  }
  if (!platforms.length) platforms = [...SCHEDULE_PLATFORMS];

  // Jam: "jam 11 pagi", "11.00", "19 malam", "jam 7 malam". Bawaan 11.00.
  let hour = 11;
  let minute = 0;
  const timeMatch = raw.toLowerCase().match(
    /(?:jam|pukul)\s*(\d{1,2})(?:[.:](\d{2}))?\s*(pagi|siang|sore|malam)?/
  ) || raw.toLowerCase().match(/\b(\d{1,2})[.:](\d{2})\s*(pagi|siang|sore|malam|wib)?\b/);
  if (timeMatch) {
    hour = Number(timeMatch[1]);
    minute = Number(timeMatch[2] || 0);
    const part = timeMatch[3] || "";
    if ((part === "malam" || part === "sore") && hour < 12) hour += 12;
    if (part === "siang" && hour >= 1 && hour <= 5) hour += 12;
    if (part === "pagi" && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return null;
  }

  // Tanggal dalam WIB.
  const nowWib = new Date(now.getTime() + 7 * 3600 * 1000);
  let year = nowWib.getUTCFullYear();
  let month = nowWib.getUTCMonth();
  let day = nowWib.getUTCDate();
  let hasDate = false;

  const explicit = norm.match(
    /\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+(\d{4}))?\b/
  );
  const numeric = norm.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  const dayName = Object.keys(SCHEDULE_DAYS).find((d) => new RegExp(`\\b${d}\\b`).test(norm));

  if (explicit) {
    day = Number(explicit[1]);
    month = SCHEDULE_MONTHS[explicit[2]];
    if (explicit[3]) year = Number(explicit[3]);
    hasDate = true;
  } else if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]) - 1;
    if (numeric[3]) year = numeric[3].length === 2 ? 2000 + Number(numeric[3]) : Number(numeric[3]);
    hasDate = true;
  } else if (/\bbesok\b/.test(norm)) {
    const d = new Date(Date.UTC(year, month, day + 1));
    year = d.getUTCFullYear(); month = d.getUTCMonth(); day = d.getUTCDate();
    hasDate = true;
  } else if (/\blusa\b/.test(norm)) {
    const d = new Date(Date.UTC(year, month, day + 2));
    year = d.getUTCFullYear(); month = d.getUTCMonth(); day = d.getUTCDate();
    hasDate = true;
  } else if (/\bhari ini\b/.test(norm)) {
    hasDate = true;
  } else if (dayName) {
    // Kemunculan berikutnya nama hari itu; hari ini hanya bila jamnya
    // masih di depan.
    const todayDow = nowWib.getUTCDay();
    let add = (SCHEDULE_DAYS[dayName] - todayDow + 7) % 7;
    if (add === 0) {
      const candidate = Date.UTC(year, month, day, hour - 7, minute);
      if (candidate <= now.getTime()) add = 7;
    }
    const d = new Date(Date.UTC(year, month, day + add));
    year = d.getUTCFullYear(); month = d.getUTCMonth(); day = d.getUTCDate();
    hasDate = true;
  }

  // Tanpa tanggal/hari sama sekali bukan perintah jadwal yang jelas
  // (mis. pertanyaan "jadwal siaran apa") — biarkan ke chat AI.
  if (!hasDate) return null;

  const scheduleAt = new Date(Date.UTC(year, month, day, hour - 7, minute));
  if (Number.isNaN(scheduleAt.getTime())) return null;
  // Tanggal eksplisit yang sudah lewat di tahun berjalan dianggap
  // maksud tahun berikutnya hanya bila tahun tidak disebut.
  if (!explicit?.[3] && !numeric?.[3] && (explicit || numeric)
    && scheduleAt.getTime() <= now.getTime()) {
    scheduleAt.setUTCFullYear(scheduleAt.getUTCFullYear() + 1);
  }
  return {
    scheduleAt: scheduleAt.toISOString(),
    platforms,
    label: formatScheduleWib(scheduleAt.toISOString()),
    platformLabel: platforms.map((p) => PLATFORM_LABELS[p]).join(" + "),
  };
}

// ---------- Studio: caption rekaman ----------

// Caption rekaman di channel Studio, contoh:
//   Judul: Hari Pertama di Deadzone
//   Game: Project Deadzone
//   Misi: cari senjata sebelum malam
//   Output: panjang+short
//   Catatan: 03:20 hampir mati, 07:10 dapat kapak
// Semua baris opsional; tanpa caption pun rekaman tetap masuk antrean.
export function parseStudioCaption(caption, fallbackTitle = "") {
  const fields = {};
  const plainLines = [];
  for (const rawLine of String(caption || "").split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = line.match(/^(judul|title|episode|game|misi|output|suara|voice|catatan|notes?|timestamp)\s*:\s*(.+)$/i);
    if (m) fields[m[1].toLowerCase()] = m[2].trim();
    else plainLines.push(line);
  }
  const title = cleanTitle(
    fields.judul || fields.title || fields.episode || plainLines[0] || fallbackTitle || "Rekaman tanpa judul",
  );
  const outputRaw = normalize(fields.output || "");
  const wantsShort = outputRaw.includes("short");
  const wantsLong = outputRaw.includes("panjang") || outputRaw.includes("keduanya")
    || outputRaw.includes("semua");
  // Tanpa baris Output, bawaan produksi adalah keduanya.
  const output = !outputRaw || (wantsShort && wantsLong)
    ? "panjang+short"
    : wantsShort ? "short" : "panjang";
  const voiceRaw = normalize(fields.suara || fields.voice || "");
  const voice = voiceRaw.includes("cewe") || voiceRaw.includes("perempuan") || voiceRaw.includes("wanita")
    ? "cewe" : "cowo";
  return {
    title,
    game: fields.game || "Project Deadzone",
    mission: fields.misi || null,
    output,
    voice,
    notes: fields.catatan || fields.note || fields.notes || fields.timestamp
      || (plainLines.length > 1 ? plainLines.slice(1).join(" ") : null),
  };
}

// ---------- penyimpanan index ----------

function createStore(env, fetchImpl) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || "";
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || "";
  const persistent = Boolean(url && token);
  const memoryFiles = new Map();
  const memoryJobs = new Map();
  const memoryKv = new Map();
  const memoryUsers = new Map();
  const memoryLedger = new Map();
  const memoryNumbers = new Map();

  async function redis(command) {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(command),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      throw new Error(`Redis error: ${data.error || res.status}`);
    }
    return data.result;
  }

  return {
    persistent,
    async putFile(file) {
      if (!persistent) { memoryFiles.set(file.id, file); return; }
      await redis(["HSET", FILES_KEY, file.id, JSON.stringify(file)]);
    },
    async getFile(id) {
      if (!persistent) return memoryFiles.get(id) || null;
      const raw = await redis(["HGET", FILES_KEY, id]);
      return raw ? JSON.parse(raw) : null;
    },
    async deleteFile(id) {
      if (!persistent) return memoryFiles.delete(id);
      return (await redis(["HDEL", FILES_KEY, id])) > 0;
    },
    async allFiles() {
      if (!persistent) return [...memoryFiles.values()];
      const flat = (await redis(["HGETALL", FILES_KEY])) || [];
      const files = [];
      for (let i = 1; i < flat.length; i += 2) {
        try { files.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
      }
      return files;
    },
    async putJob(job) {
      if (!persistent) { memoryJobs.set(job.id, job); return; }
      await redis(["HSET", STUDIO_JOBS_KEY, job.id, JSON.stringify(job)]);
    },
    async getJob(id) {
      if (!persistent) return memoryJobs.get(id) || null;
      const raw = await redis(["HGET", STUDIO_JOBS_KEY, id]);
      return raw ? JSON.parse(raw) : null;
    },
    async allJobs() {
      if (!persistent) return [...memoryJobs.values()];
      const flat = (await redis(["HGETALL", STUDIO_JOBS_KEY])) || [];
      const jobs = [];
      for (let i = 1; i < flat.length; i += 2) {
        try { jobs.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
      }
      return jobs;
    },
    async putUser(user) {
      if (!persistent) { memoryUsers.set(String(user.id), user); return; }
      await redis(["HSET", USERS_KEY, String(user.id), JSON.stringify(user)]);
    },
    async getUser(id) {
      if (!persistent) return memoryUsers.get(String(id)) || null;
      const raw = await redis(["HGET", USERS_KEY, String(id)]);
      return raw ? JSON.parse(raw) : null;
    },
    async allUsers() {
      if (!persistent) return [...memoryUsers.values()];
      const flat = (await redis(["HGETALL", USERS_KEY])) || [];
      const users = [];
      for (let i = 1; i < flat.length; i += 2) {
        try { users.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
      }
      return users;
    },
    // Saldo dan hold disimpan sebagai angka Redis terpisah supaya
    // INCRBY atomik: debit yang membuat saldo minus langsung dibatalkan
    // pemanggil dengan INCRBY balik, tanpa lomba baca-ubah-tulis.
    async incrNumber(key, delta) {
      if (!persistent) {
        const next = (memoryNumbers.get(key) || 0) + delta;
        memoryNumbers.set(key, next);
        return next;
      }
      return Number(await redis(["INCRBY", key, String(delta)]));
    },
    async getNumber(key) {
      if (!persistent) return memoryNumbers.get(key) || 0;
      return Number((await redis(["GET", key])) || 0);
    },
    async addLedger(entry) {
      if (!persistent) { memoryLedger.set(entry.id, entry); return; }
      await redis(["HSET", LEDGER_KEY, entry.id, JSON.stringify(entry)]);
    },
    async ledgerFor(userId) {
      let entries;
      if (!persistent) {
        entries = [...memoryLedger.values()];
      } else {
        const flat = (await redis(["HGETALL", LEDGER_KEY])) || [];
        entries = [];
        for (let i = 1; i < flat.length; i += 2) {
          try { entries.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
        }
      }
      return entries
        .filter((e) => String(e.userId) === String(userId))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
    },
    // Hash generik untuk Downloader (job + cache file_id).
    async hashPut(hashKey, field, value) {
      if (!persistent) {
        if (!memoryKv.has(hashKey)) memoryKv.set(hashKey, new Map());
        memoryKv.get(hashKey).set(field, value);
        return;
      }
      await redis(["HSET", hashKey, field, value]);
    },
    async hashGet(hashKey, field) {
      if (!persistent) return memoryKv.get(hashKey)?.get(field) ?? null;
      return redis(["HGET", hashKey, field]);
    },
    async hashDel(hashKey, field) {
      if (!persistent) return memoryKv.get(hashKey)?.delete(field) ? 1 : 0;
      return redis(["HDEL", hashKey, field]);
    },
    async hashAll(hashKey) {
      if (!persistent) return [...(memoryKv.get(hashKey) || new Map())].flat();
      return (await redis(["HGETALL", hashKey])) || [];
    },
    async getKv(key) {
      if (!persistent) return memoryKv.get(key) || null;
      return redis(["GET", key]);
    },
    async setKv(key, value, ttlSec) {
      if (!persistent) { memoryKv.set(key, value); return; }
      await redis(["SET", key, value, "EX", String(ttlSec)]);
    },
    async delKv(key) {
      if (!persistent) { memoryKv.delete(key); return; }
      await redis(["DEL", key]);
    },
    // Klaim update_id sekali saja: Telegram mengulang webhook bila jawaban
    // AI lambat, tanpa ini file/jawaban bisa terkirim dua kali.
    async claimUpdate(updateId) {
      const key = `aiverse:update:${updateId}`;
      if (!persistent) {
        if (memoryKv.has(key)) return false;
        memoryKv.set(key, "1");
        return true;
      }
      const result = await redis(["SET", key, "1", "NX", "EX", "3600"]);
      return result === "OK";
    },
  };
}

// ---------- AI gratis ----------

async function askAi(env, fetchImpl, history, userText) {
  const provider = (env.AI_PROVIDER || (env.OPENROUTER_API_KEY ? "openrouter" : "kilo")).toLowerCase();
  const messages = [
    {
      role: "system",
      content:
        "Kamu Aiverse (Assistant Intelligent Multiverse), asisten AI di Telegram versi " + VERSION + ". " +
        "Jawab dalam Bahasa Indonesia yang natural dan ringkas, kecuali pengguna memakai bahasa lain. Tanpa emoticon. " +
        "Fitur Aiverse yang benar-benar tersedia: chat AI bebas dan /ai dengan ingatan percakapan pendek serta /lupa; " +
        "gudang file dari channel privat milik admin dengan /cari <judul>, pencarian bahasa biasa, /list, dan tombol unduh; " +
        "Mini App katalog lewat tombol Buka Katalog atau /katalog, lengkap dengan pencarian, kategori, kirim file ke chat, dan request file ke admin; " +
        "Studio produksi konten lewat /studio, /antrean, dan /hasil: admin memakai channel privat Aiverse Studio Storage dan bisa menulis perintah jadwal bahasa biasa " +
        "seperti 'Jadwal hari selasa jam 11 pagi di 3 platform' untuk YouTube, TikTok, dan Threads; klien beta undangan mengirim rekaman langsung ke bot " +
        "dengan caption Judul/Game/Misi/Suara/Catatan, memakai saldo token (1 video normal 250.000 token, setara Rp500; paket coba Rp2.000 = 1.000.000 token = 4 video), " +
        "preview hasil bertombol Setujui/Revisi dikirim ke pemilik job, dan /saldo, /riwayat, /kode adalah perintah token klien. " +
        "Pembelian token di AfiStore adalah fase berikutnya dan belum tersedia, jadi jangan mengaku klien sudah bisa membeli token di bot atau Mini App; " +
        "admin juga punya /status, /index, dan /hapus, sedangkan semua pengguna bisa memakai /myid dan /help. " +
        "Bila pengguna minta file, arahkan memakai /cari <judul> atau /katalog. Jangan mengarang isi gudang file. " +
        "Downloader YouTube/TikTok beta khusus admin tersedia di tab Downloader Mini App (Instagram belum); "
        + "Mode Modder beta khusus admin lewat /modder: admin kirim APK maksimal 20 MB, Muse membongkarnya dengan REA dan hasil balik ke Telegram beserta tombol opsi lanjutan; " +
        "Fitur yang belum tersedia: generate gambar, analisis dokumen/gambar, AI Tools, dan Premium; " +
        "jangan mengaku fitur itu ada. Jangan mengaku sebagai Muse atau model lain.",
    },
    ...history,
    { role: "user", content: userText },
  ];

  let endpoint;
  let headers = { "Content-Type": "application/json" };
  let model;
  if (provider === "openrouter") {
    if (!env.OPENROUTER_API_KEY) throw new Error("OPENROUTER_API_KEY belum diisi");
    model = env.AI_MODEL || "openrouter/free";
    if (!model.endsWith(":free") && model !== "openrouter/free") {
      throw new Error("Model OpenRouter harus varian gratis (:free)");
    }
    endpoint = "https://openrouter.ai/api/v1/chat/completions";
    headers.Authorization = `Bearer ${env.OPENROUTER_API_KEY}`;
  } else {
    // Kilo AI Gateway: model gratis jalan tanpa key. Penting: jangan kirim
    // header Authorization sama sekali, key palsu pun ditolak 401.
    model = env.AI_MODEL || "kilo-auto/free";
    endpoint = "https://ai-gateway.kilo.ai/api/v1/chat/completions";
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);
  try {
    const res = await fetchImpl(endpoint, {
      method: "POST",
      headers,
      // Model gratis sering model reasoning: token berpikir ikut terhitung,
      // max_tokens kecil membuat jawaban akhir kosong (teruji 24 Des 2026).
      body: JSON.stringify({ model, messages, max_tokens: 1600 }),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(`AI ${provider} error ${res.status}: ${data?.error?.message || "tidak diketahui"}`);
    }
    const answer = data?.choices?.[0]?.message?.content?.trim();
    if (!answer) throw new Error("AI mengembalikan jawaban kosong");
    return answer;
  } finally {
    clearTimeout(timer);
  }
}

// ---------- bot ----------

export function createBot({ env = process.env, fetchImpl = fetch } = {}) {
  const token = env.TELEGRAM_BOT_TOKEN || "";
  const adminIds = new Set(
    String(env.ADMIN_IDS || "").split(",").map((s) => s.trim()).filter(Boolean),
  );
  // ID channel Telegram selalu negatif (-100...); terima juga bila
  // tanda minusnya tertinggal saat mengisi env.
  const normalizeChannelId = (value) => {
    const raw = String(value || "").trim().replace(/^["']|["']$/g, "");
    return /^\d+$/.test(raw) ? `-${raw}` : raw;
  };
  const storageChannelId = normalizeChannelId(env.STORAGE_CHANNEL_ID);
  // Channel rekaman Studio dipisah dari gudang katalog supaya rekaman
  // mentah tidak ikut muncul di /list dan Mini App.
  const studioChannelId = normalizeChannelId(env.STUDIO_CHANNEL_ID);
  const studioWorkerSecret = String(env.STUDIO_WORKER_SECRET || "");
  const downloaderWorkerSecret = String(env.DOWNLOADER_WORKER_SECRET || "");
  const store = createStore(env, fetchImpl);
  const rate = new Map(); // userId -> [timestamps]

  const isAdmin = (userId) => adminIds.has(String(userId));

  // ---------- akun klien dan token ----------
  const balanceKey = (userId) => `aiverse:bal:${userId}`;
  const holdKey = (userId) => `aiverse:hold:${userId}`;
  const fmtToken = (n) => Number(n || 0).toLocaleString("id-ID");

  async function ensureUser(userId, name = "") {
    if (!userId) return null;
    let user = await store.getUser(userId).catch(() => null);
    if (!user) {
      user = {
        id: String(userId), name: String(name || "").slice(0, 80),
        beta: false, banned: false, trialUsed: false,
        createdAt: new Date().toISOString(),
      };
      await store.putUser(user);
    } else if (name && user.name !== name) {
      user = { ...user, name: String(name).slice(0, 80) };
      await store.putUser(user);
    }
    return user;
  }

  async function ledger(userId, type, amount, note = "", jobId = null) {
    const entry = {
      id: `${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`,
      userId: String(userId), type, amount, note, jobId,
      at: new Date().toISOString(),
    };
    await store.addLedger(entry).catch(() => {});
    return entry;
  }

  // Tahan token sebelum job diterima. INCRBY atomik; saldo minus berarti
  // tidak cukup dan debit dibatalkan saat itu juga.
  async function holdTokens(userId, amount, jobId) {
    const after = await store.incrNumber(balanceKey(userId), -amount);
    if (after < 0) {
      await store.incrNumber(balanceKey(userId), amount);
      return false;
    }
    await store.incrNumber(holdKey(userId), amount);
    await ledger(userId, "hold", -amount, "Token ditahan untuk job Studio", jobId);
    return true;
  }

  async function refundHold(job, note = "Hold token kembali") {
    if (!job.ownerId || !job.holdTokens || job.holdSettled) return 0;
    const amount = job.holdTokens;
    await store.incrNumber(holdKey(job.ownerId), -amount);
    await store.incrNumber(balanceKey(job.ownerId), amount);
    await ledger(job.ownerId, "refund", amount, note, job.id);
    job.holdSettled = true;
    return amount;
  }

  const estimateCharge = (job) => Math.min(
    TOKEN_CAP_JOB,
    Math.max(TOKEN_MIN_JOB, Math.round((job.workSeconds || 0) * TOKEN_RATE_PER_SEC)),
  );

  // Potongan final saat klien menyetujui preview: hold dipakai membayar,
  // kekurangan diambil dari saldo bila ada, kelebihan hold kembali.
  async function settleCharge(job) {
    if (!job.ownerId || job.holdSettled) return job.chargedTokens || 0;
    let charge = estimateCharge(job);
    const hold = job.holdTokens || 0;
    await store.incrNumber(holdKey(job.ownerId), -hold);
    if (charge > hold) {
      const extra = charge - hold;
      const after = await store.incrNumber(balanceKey(job.ownerId), -extra);
      if (after < 0) {
        await store.incrNumber(balanceKey(job.ownerId), extra);
        charge = hold; // saldo tidak cukup: tagihan dibatasi hold yang sudah dibayar di depan
      }
    } else if (hold > charge) {
      await store.incrNumber(balanceKey(job.ownerId), hold - charge);
    }
    job.chargedTokens = charge;
    job.holdSettled = true;
    await ledger(job.ownerId, "potong", -charge,
      `Studio ${job.workSeconds || 0} detik kerja`, job.id);
    return charge;
  }

  function rateLimited(userId, limit = 20, windowMs = 60000) {
    const now = Date.now();
    const hits = (rate.get(userId) || []).filter((t) => now - t < windowMs);
    hits.push(now);
    rate.set(userId, hits);
    return hits.length > limit;
  }

  async function tg(method, payload) {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) {
      throw new Error(`Telegram ${method} gagal: ${data.description || res.status}`);
    }
    return data.result;
  }

  const sendText = (chatId, text, extra = {}) =>
    tg("sendMessage", { chat_id: chatId, text, parse_mode: "HTML", ...extra });

  // Tree pendek satu karakter (├ └): garis panjang makan tempat di
  // font Telegram dan bikin baris patah di layar HP.
  function displayTitle(file) {
    let title = String(file.title || "");
    if (file.quality) {
      title = title.replace(new RegExp(`[-_ ]${file.quality}p?$`, "i"), "");
    }
    return title;
  }
  const badge = (file) => (file.quality ? ` [${escapeHtml(file.quality)}]` : "");

  function fileCaption(file) {
    const rows = [`Ukuran: ${formatSize(file.size)}`];
    if (file.duration) rows.push(`Durasi: ${formatDuration(file.duration)}`);
    if (file.width && file.height) rows.push(`Resolusi: ${file.width}x${file.height}`);
    rows.push("Aiverse");
    const lines = [`<b>${escapeHtml(displayTitle(file))}</b>${badge(file)}`];
    rows.forEach((row, i) => lines.push(`${i === rows.length - 1 ? "└" : "├"} ${row}`));
    return lines.join("\n");
  }

  async function deliverFile(chatId, file) {
    const methodByKind = {
      document: "sendDocument",
      video: "sendVideo",
      audio: "sendAudio",
      animation: "sendAnimation",
      voice: "sendVoice",
      photo: "sendPhoto",
    };
    const fieldByKind = {
      document: "document",
      video: "video",
      audio: "audio",
      animation: "animation",
      voice: "voice",
      photo: "photo",
    };
    try {
      await tg(methodByKind[file.kind] || "sendDocument", {
        chat_id: chatId,
        [fieldByKind[file.kind] || "document"]: file.fileId,
        caption: fileCaption(file),
        parse_mode: "HTML",
      });
    } catch (err) {
      // Cadangan: salin pesan aslinya dari gudang bila file_id ditolak.
      if (file.sourceChatId && file.sourceMessageId) {
        await tg("copyMessage", {
          chat_id: chatId,
          from_chat_id: file.sourceChatId,
          message_id: file.sourceMessageId,
        });
      } else {
        throw err;
      }
    }
  }

  function resultButtons(files) {
    // Grid dua kolom seperti bot katalog: judul dipotong supaya muat,
    // ukuran file tampil di caption saat file terkirim.
    const buttons = files.map((f) => ({
      text: `${displayTitle(f)}${f.quality ? ` [${f.quality}]` : ""}`.slice(0, 32),
      callback_data: `dl:${f.id}`,
    }));
    const rows = [];
    for (let i = 0; i < buttons.length; i += 2) rows.push(buttons.slice(i, i + 2));
    return { inline_keyboard: rows };
  }

  async function doSearch(chatId, query) {
    const files = await store.allFiles();
    if (!files.length) {
      await sendText(chatId, "<b>Gudang Aiverse</b>\n└ masih kosong, admin perlu upload file dulu.");
      return;
    }
    const results = searchFiles(files, query);
    if (!results.length) {
      await sendText(
        chatId,
        `<b>Hasil cari:</b> ${escapeHtml(query)}\n└ tidak ketemu, coba /list`,
      );
      return;
    }
    await sendText(chatId, `<b>Hasil cari:</b> ${escapeHtml(query)}\n└ ${results.length} file, ketuk untuk unduh`, {
      reply_markup: resultButtons(results),
    });
  }

  async function doList(chatId) {
    const files = (await store.allFiles())
      .sort((a, b) => String(b.indexedAt).localeCompare(String(a.indexedAt)))
      .slice(0, MAX_RESULTS);
    if (!files.length) {
      await sendText(chatId, "<b>Gudang Aiverse</b>\n└ masih kosong");
      return;
    }
    await sendText(chatId, `<b>File terbaru</b>\n└ ${files.length} file, ketuk untuk unduh`, { reply_markup: resultButtons(files) });
  }

  async function indexMessage(message, { notifyChatId = null } = {}) {
    const file = extractFile(message);
    if (!file) return null;
    await store.putFile(file);
    if (notifyChatId) {
      await sendText(
        notifyChatId,
        `<b>Terindeks</b>\n├ ${escapeHtml(displayTitle(file))}${badge(file)}\n├ Ukuran: ${formatSize(file.size)}\n└ ID: <code>${file.id}</code>`,
      );
    }
    return file;
  }

  // ---------- Studio produksi konten ----------
  // Aiverse di Vercel jadi pintu depan: menerima rekaman dari channel
  // Studio, mencatat antrean + status di Upstash, dan memberi tahu admin.
  // Dapur produksinya (download file besar, bedah rekaman, voice, edit)
  // ada di komputer Muse dan berbicara lewat API worker /api/studio.

  const studioStatusLabel = (status) => ({
    antrean: "Antrean",
    dibedah: "Dibedah",
    naskah: "Naskah",
    voice: "Voice",
    editing: "Editing",
    preview: "Preview",
    disetujui: "Disetujui",
    revisi: "Revisi",
    jadwal: "Menunggu Penjadwalan",
    selesai: "Selesai",
    gagal: "Gagal",
  }[status] || status || "Antrean");

  async function notifyAdmins(text, extra = {}) {
    let delivered = 0;
    for (const adminId of adminIds) {
      try { await sendText(adminId, text, extra); delivered++; } catch { /* admin lain tetap dicoba */ }
    }
    return delivered;
  }

  function studioJobText(job, heading = "Aiverse Studio") {
    const rows = [
      `Status: ${studioStatusLabel(job.status)}`,
      `Game: ${job.game || "Project Deadzone"}`,
      `Output: ${job.output || "panjang+short"}`,
      `Ukuran: ${formatSize(job.size)}`,
    ];
    if (job.mission) rows.push(`Misi: ${job.mission}`);
    if (job.ownerId) rows.push(`Suara: ${job.voice === "cewe" ? "cewe universal" : "cowo universal"}`);
    if (job.holdTokens && !job.holdSettled) rows.push(`Token ditahan: ${fmtToken(job.holdTokens)}`);
    if (job.chargedTokens) rows.push(`Token terpakai: ${fmtToken(job.chargedTokens)}`);
    if (job.notes) rows.push(`Catatan: ${job.notes}`);
    if (job.resultTitle) rows.push(`Hasil: ${job.resultTitle}`);
    if (job.scheduleAt) rows.push(`Jadwal: ${formatScheduleWib(job.scheduleAt)}`);
    if (Array.isArray(job.platforms) && job.platforms.length) {
      rows.push(`Platform: ${job.platforms.map((p) => PLATFORM_LABELS[p] || p).join(" + ")}`);
    }
    rows.push(`ID: ${job.id}`);
    const lines = [`<b>${escapeHtml(heading)}</b>`, `├ ${escapeHtml(job.title)}`];
    rows.forEach((row, i) => {
      lines.push(`${i === rows.length - 1 ? "└" : "├"} ${escapeHtml(row)}`);
    });
    return lines.join("\n");
  }

  // Preview dan revisi masih pekerjaan aktif; yang sudah disetujui,
  // selesai, atau gagal tidak lagi dihitung antrean aktif.
  const isActiveStudioJob = (job) => !["disetujui", "selesai", "gagal"].includes(job.status);

  const studioPreviewButtons = (jobId) => ({
    inline_keyboard: [[
      { text: "Setujui", callback_data: `studio:setujui:${jobId}` },
      { text: "Revisi", callback_data: `studio:revisi:${jobId}` },
    ]],
  });

  async function sendStudioResultVideo(chatId, job, { withButtons = false } = {}) {
    if (!job.resultFileId) return;
    const caption = `<b>${escapeHtml(job.resultTitle || job.title)}</b>\n└ Aiverse Studio`;
    const extra = withButtons ? { reply_markup: studioPreviewButtons(job.id) } : {};
    await tg("sendVideo", {
      chat_id: chatId, video: job.resultFileId, caption, parse_mode: "HTML", ...extra,
    }).catch(() => tg("sendDocument", {
      chat_id: chatId, document: job.resultFileId, caption, parse_mode: "HTML", ...extra,
    })).catch(() => {});
  }

  // Gerbang persetujuan: hasil produksi berhenti di preview dulu,
  // admin menekan Setujui/Revisi sebelum apa pun dijadwalkan.
  async function notifyStudioPreview(job) {
    if (job.ownerId) {
      const balance = await store.getNumber(balanceKey(job.ownerId)).catch(() => 0);
      await sendText(job.ownerId, [
        "<b>Preview siap</b>",
        `├ ${escapeHtml(job.resultTitle || job.title)}`,
        `├ Waktu kerja ${formatDuration(job.workSeconds) || "0:00"}`,
        `├ Token terpakai ${fmtToken(estimateCharge(job))}`,
        `└ Sisa saldo ${fmtToken(balance)} token`,
      ].join("\n")).catch(() => {});
      await sendStudioResultVideo(job.ownerId, job, { withButtons: true });
      await notifyAdmins(studioJobText(job, "Preview klien siap")).catch(() => {});
      return;
    }
    await notifyAdmins(studioJobText(job, "Preview Studio siap — menunggu persetujuan")).catch(() => {});
    for (const adminId of adminIds) {
      await sendStudioResultVideo(adminId, job, { withButtons: true });
    }
  }

  async function queueStudioMessage(message) {
    const file = extractFile(message);
    if (!file || !["video", "document", "animation"].includes(file.kind)) return null;
    const caption = message.caption || file.caption || "";
    // Hasil produksi yang diupload balik ke channel Studio memakai caption
    // "Hasil: job-xxxx". Job yang sama masuk preview menunggu persetujuan
    // admin (bukan langsung selesai) dan resultFileId terisi untuk /hasil,
    // bukan membuat antrean baru.
    // Rekaman klien diteruskan bot ke channel Studio dengan baris
    // "Job: job-xxxx"; postingan channel itu bukan job baru, job-nya
    // sudah dibuat saat klien mengirim rekaman ke bot.
    const forwardedMatch = caption.match(/^Job:\s*(job-[a-f0-9]{10})\s*$/im);
    if (forwardedMatch) {
      const target = await store.getJob(forwardedMatch[1]).catch(() => null);
      if (target) {
        target.sourceChatId = message.chat?.id ?? target.sourceChatId;
        target.sourceMessageId = message.message_id ?? target.sourceMessageId;
        target.updatedAt = new Date().toISOString();
        await store.putJob(target);
        return target;
      }
    }
    const resultMatch = caption.match(/^Hasil:\s*(job-[a-f0-9]{10})\s*$/im);
    if (resultMatch) {
      const target = await store.getJob(resultMatch[1]).catch(() => null);
      if (!target) {
        await notifyAdmins(
          `<b>Hasil Studio tidak dikenal</b>\n└ job <code>${escapeHtml(resultMatch[1])}</code> tidak ada di antrean`,
        ).catch(() => {});
        return null;
      }
      // File hasil yang sama tidak mengulang notifikasi preview.
      if (target.resultFileId === file.fileId
        && ["preview", "disetujui", "jadwal", "selesai"].includes(target.status)) return target;
      const titleMatch = caption.match(/^Judul Hasil:\s*(.+)$/im);
      const now = new Date().toISOString();
      const workSeconds = (target.workSeconds || 0) + (target.workStartedAt
        ? Math.max(0, Math.round((Date.now() - Date.parse(target.workStartedAt)) / 1000))
        : 0);
      const done = {
        ...target,
        status: "preview",
        workSeconds,
        workStartedAt: null,
        resultFileId: file.fileId,
        resultTitle: (titleMatch?.[1] || target.resultTitle || target.title).trim(),
        resultSize: file.size,
        updatedAt: now,
      };
      await store.putJob(done);
      await notifyStudioPreview(done);
      return done;
    }
    const parsed = parseStudioCaption(caption, file.title);
    const id = `job-${createHash("sha1")
      .update(file.fileUniqueId || file.fileId)
      .digest("hex")
      .slice(0, 10)}`;
    const existing = await store.getJob(id).catch(() => null);
    const now = new Date().toISOString();
    const job = {
      ...(existing || {}),
      id,
      title: parsed.title,
      game: parsed.game,
      mission: parsed.mission,
      output: parsed.output,
      voice: parsed.voice,
      ownerId: existing?.ownerId || null,
      notes: parsed.notes,
      caption: message.caption || file.caption || null,
      kind: file.kind,
      fileId: file.fileId,
      fileUniqueId: file.fileUniqueId,
      fileName: file.fileName,
      mimeType: file.mimeType,
      size: file.size,
      duration: file.duration,
      width: file.width,
      height: file.height,
      sourceChatId: message.chat?.id ?? null,
      sourceMessageId: message.message_id ?? null,
      // Edit caption di channel tidak boleh mengulang produksi yang
      // sudah berjalan atau selesai.
      status: existing?.status || "antrean",
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
    await store.putJob(job);
    if (!existing) {
      await notifyAdmins(studioJobText(job, "Rekaman Studio masuk")).catch(() => {});
    }
    return job;
  }

  async function sortedJobs() {
    return (await store.allJobs())
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  // Mode klien: admin bisa merasakan alur klien persis seperti klien
  // beta (menu, upload, hold token) tanpa akun Telegram kedua.
  const asAdminView = async (userId) => {
    if (!isAdmin(userId)) return false;
    const user = await store.getUser(userId).catch(() => null);
    return !user?.clientMode;
  };
  const jobsFor = async (userId) => {
    const jobs = await sortedJobs();
    return (await asAdminView(userId))
      ? jobs
      : jobs.filter((j) => String(j.ownerId) === String(userId));
  };

  async function doStudioMenu(chatId, userId) {
    if (await asAdminView(userId)) {
      const jobs = await sortedJobs();
      const active = jobs.filter(isActiveStudioJob).length;
      const lines = [
        "<b>Aiverse Studio</b>",
        "Produksi konten dari rekaman gameplay",
        "",
        `├ Channel rekaman: ${studioChannelId ? `terkunci •••${studioChannelId.slice(-4)}` : "belum dikunci"}`,
        `├ Antrean aktif: ${active}`,
        `└ Total job: ${jobs.length}`,
      ];
      if (!studioChannelId) {
        lines.push(
          "",
          "Setup sekali: buat channel privat Aiverse Studio Storage, jadikan bot ini admin,",
          "forward satu postingannya ke bot untuk melihat ID channel, lalu isi",
          "<code>STUDIO_CHANNEL_ID</code> di Vercel dan redeploy.",
        );
      }
      await sendText(chatId, lines.join("\n"), {
        reply_markup: {
          inline_keyboard: [[
            { text: "Antrean", callback_data: "studio:antrean" },
            { text: "Hasil Terakhir", callback_data: "studio:hasil" },
            { text: "Cara Upload", callback_data: "studio:cara" },
          ]],
        },
      });
      return;
    }
    const user = await ensureUser(userId);
    if (!user?.beta || user.banned) {
      await sendText(chatId, [
        "<b>Aiverse Studio</b>",
        "├ Studio klien masih beta undangan",
        `├ ID Telegram kamu: <code>${userId}</code>`,
        "└ Kirim ID itu ke admin untuk minta akses beta dan token trial",
      ].join("\n"));
      return;
    }
    const balance = await store.getNumber(balanceKey(userId));
    const mine = await jobsFor(userId);
    const active = mine.filter(isActiveStudioJob).length;
    await sendText(chatId, [
      "<b>Aiverse Studio</b>",
      "Rekaman gameplay jadi Short siap upload",
      "",
      `├ Saldo: ${fmtToken(balance)} token (cukup ±${Math.floor(balance / TOKEN_MIN_JOB)} video)`,
      `├ Job aktif saya: ${active}`,
      "└ Kirim rekaman langsung ke chat ini dengan caption format Cara Kirim",
    ].join("\n"), {
      reply_markup: {
        inline_keyboard: [[
          { text: "Antrean Saya", callback_data: "studio:antrean" },
          { text: "Hasil Saya", callback_data: "studio:hasil" },
          { text: "Cara Kirim", callback_data: "studio:cara" },
        ]],
      },
    });
  }

  async function doStudioQueue(chatId, userId) {
    const jobs = (await jobsFor(userId)).slice(0, 8);
    if (!jobs.length) {
      await sendText(chatId, (await asAdminView(userId))
        ? "<b>Antrean Studio</b>\n└ masih kosong, upload rekaman ke channel Studio dulu."
        : "<b>Antrean Saya</b>\n└ masih kosong, kirim rekaman ke chat ini untuk mulai.");
      return;
    }
    const lines = [`<b>${(await asAdminView(userId)) ? "Antrean Studio" : "Antrean Saya"}</b>`];
    jobs.forEach((job, i) => {
      const branch = i === jobs.length - 1 ? "└" : "├";
      lines.push(
        `${branch} [${studioStatusLabel(job.status)}] ${escapeHtml(job.title)} • ${formatSize(job.size)} • <code>${job.id}</code>`,
      );
    });
    await sendText(chatId, lines.join("\n"));
  }

  async function doStudioResult(chatId, userId) {
    const job = (await jobsFor(userId))
      .find((j) => ["preview", "disetujui", "jadwal", "selesai"].includes(j.status));
    if (!job) {
      await sendText(chatId, "<b>Hasil Studio</b>\n└ belum ada video hasil produksi.");
      return;
    }
    await sendText(chatId, studioJobText(job, "Hasil Studio terakhir"));
    await sendStudioResultVideo(chatId, job, { withButtons: job.status === "preview" });
  }

  async function doStudioHow(chatId, userId) {
    if (!(await asAdminView(userId))) {
      await sendText(chatId, [
        "<b>Cara kirim rekaman Studio</b>",
        "├ Rekam gameplay tanpa voice, suara game tetap nyala",
        "├ Kirim videonya langsung ke chat ini sebagai File/Dokumen",
        "├ Jangan kirim sebagai video biasa supaya tidak dikompres Telegram",
        "├ Maksimal 10 menit dan 1 GB, satu job aktif per akun",
        "└ Caption-nya pakai format ini:",
        "",
        "<code>Judul: Lab rahasia",
        "Game: Project Deadzone",
        "Misi: cari serum",
        "Suara: cowo",
        "Catatan: tegang, jangan spoiler akhir</code>",
        "",
        "Suara bisa cowo atau cewe. Token ditahan 250.000 saat rekaman diterima,",
        "preview hasil dikirim ke chat ini dengan tombol Setujui/Revisi.",
      ].join("\n"));
      return;
    }
    await sendText(chatId, [
      "<b>Cara upload rekaman Studio</b>",
      "├ Rekam gameplay tanpa voice, suara game tetap nyala",
      "├ Upload ke channel Aiverse Studio Storage sebagai File/Dokumen",
      "├ Jangan kirim sebagai video biasa supaya tidak dikompres Telegram",
      "└ Caption-nya pakai format ini:",
      "",
      "<code>Judul: Hari Pertama di Deadzone",
      "Game: Project Deadzone",
      "Misi: cari senjata sebelum malam",
      "Output: panjang+short",
      "Catatan: 03:20 hampir mati, 07:10 dapat kapak</code>",
      "",
      "Sesudah upload, rekaman otomatis masuk antrean dan admin diberi tahu.",
    ].join("\n"));
  }

  // Rekaman klien: validasi beta, batas, antrean, lalu tahan token dan
  // teruskan file ke channel Studio memakai file_id (tanpa unduh ulang,
  // jadi tidak kena batas unduh Bot API 20 MB). Worker mengunduh dari
  // channel seperti rekaman admin.
  async function queueClientMessage(message) {
    const chatId = message.chat.id;
    const userId = message.from?.id;
    const file = extractFile(message);
    const user = await ensureUser(userId,
      [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" "));
    if (!user?.beta || user.banned) {
      await sendText(chatId, [
        "<b>Aiverse Studio</b>",
        "├ Studio klien masih beta undangan",
        `├ ID Telegram kamu: <code>${userId}</code>`,
        "└ Kirim ID itu ke admin untuk minta akses beta dan token trial",
      ].join("\n"));
      return null;
    }
    if (!["video", "document", "animation"].includes(file.kind)) {
      await sendText(chatId, "Kirim rekamannya sebagai video atau File/Dokumen ya. Ketik /studio lalu Cara Kirim untuk format caption-nya.");
      return null;
    }
    if (file.duration && file.duration > CLIENT_MAX_DURATION_SEC) {
      await sendText(chatId, `Rekaman maksimal 10 menit, punyamu ${formatDuration(file.duration)}. Potong dulu ya, token belum terpotong.`);
      return null;
    }
    if (file.size && file.size > CLIENT_MAX_SIZE) {
      await sendText(chatId, `Rekaman maksimal 1 GB, punyamu ${formatSize(file.size)}. Token belum terpotong.`);
      return null;
    }
    const jobs = await store.allJobs();
    if (jobs.some((j) => String(j.ownerId) === String(userId) && isActiveStudioJob(j))) {
      await sendText(chatId, "Masih ada job aktif punyamu. Tunggu preview-nya selesai dulu ya, satu job aktif per akun.");
      return null;
    }
    if (jobs.filter(isActiveStudioJob).length >= STUDIO_QUEUE_MAX) {
      await sendText(chatId, "Antrean produksi sedang penuh. Coba lagi nanti ya, token belum terpotong.");
      return null;
    }
    const parsed = parseStudioCaption(message.caption || file.caption || "", file.title);
    const id = `job-${createHash("sha1")
      .update(`${userId}:${file.fileUniqueId || file.fileId}`)
      .digest("hex").slice(0, 10)}`;
    if (await store.getJob(id).catch(() => null)) {
      await sendText(chatId, "Rekaman yang sama sudah pernah masuk antrean. Kirim rekaman lain ya.");
      return null;
    }
    if (!(await holdTokens(userId, TOKEN_HOLD_JOB, id))) {
      const balance = await store.getNumber(balanceKey(userId));
      await sendText(chatId, [
        "<b>Saldo token kurang</b>",
        `├ Saldo: ${fmtToken(balance)} token`,
        `└ Satu video butuh ${fmtToken(TOKEN_MIN_JOB)} token`,
      ].join("\n"));
      return null;
    }
    const now = new Date().toISOString();
    const job = {
      id, ownerId: String(userId), voice: parsed.voice,
      title: parsed.title, game: parsed.game, mission: parsed.mission,
      output: "short", notes: parsed.notes,
      caption: message.caption || file.caption || null,
      kind: file.kind, fileId: file.fileId, fileUniqueId: file.fileUniqueId,
      fileName: file.fileName, mimeType: file.mimeType, size: file.size,
      duration: file.duration, width: file.width, height: file.height,
      sourceChatId: chatId, sourceMessageId: message.message_id ?? null,
      status: "antrean", holdTokens: TOKEN_HOLD_JOB, holdSettled: false,
      workSeconds: 0, workStartedAt: null, revisionCount: 0,
      createdAt: now, updatedAt: now,
    };
    await store.putJob(job);
    try {
      if (!studioChannelId) throw new Error("channel Studio belum dikunci");
      const caption = [
        `Judul: ${job.title}`, `Game: ${job.game}`,
        job.mission ? `Misi: ${job.mission}` : null,
        `Suara: ${job.voice}`, job.notes ? `Catatan: ${job.notes}` : null,
        `Job: ${job.id}`, `Owner: ${userId}`,
      ].filter(Boolean).join("\n").slice(0, 1000);
      const method = file.kind === "video" ? "sendVideo" : "sendDocument";
      const field = file.kind === "video" ? "video" : "document";
      await tg(method, { chat_id: studioChannelId, [field]: file.fileId, caption });
    } catch {
      await refundHold(job, "Rekaman gagal diteruskan, hold kembali");
      job.status = "gagal";
      job.updatedAt = new Date().toISOString();
      await store.putJob(job);
      await sendText(chatId, "Rekaman gagal diteruskan ke dapur produksi. Token yang ditahan sudah kembali penuh, coba lagi nanti ya.");
      return null;
    }
    const position = (await store.allJobs())
      .filter(isActiveStudioJob)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .findIndex((j) => j.id === id) + 1;
    await sendText(chatId, [
      "<b>Rekaman masuk antrean</b>",
      `├ ${escapeHtml(job.title)}`,
      `├ Job <code>${job.id}</code> · posisi antrean ${position}`,
      `├ Token ditahan ${fmtToken(TOKEN_HOLD_JOB)}`,
      "└ Preview dikirim ke chat ini",
    ].join("\n"));
    await notifyAdmins(studioJobText(job, "Rekaman klien masuk")).catch(() => {});
    return job;
  }

  async function doSaldo(chatId, userId) {
    await ensureUser(userId);
    const balance = await store.getNumber(balanceKey(userId));
    const hold = await store.getNumber(holdKey(userId));
    await sendText(chatId, [
      "<b>Saldo Token Aiverse</b>",
      `├ Saldo: ${fmtToken(balance)} token (cukup ±${Math.floor(balance / TOKEN_MIN_JOB)} video)`,
      `├ Ditahan job aktif: ${fmtToken(hold)} token`,
      "└ Satu video normal 250.000 token, setara Rp500",
    ].join("\n"));
  }

  async function doRiwayat(chatId, userId) {
    const entries = (await store.ledgerFor(userId)).slice(0, 10);
    if (!entries.length) {
      await sendText(chatId, "<b>Riwayat Token</b>\n└ belum ada transaksi token.");
      return;
    }
    const lines = ["<b>Riwayat Token</b>"];
    entries.forEach((e, i) => {
      const branch = i === entries.length - 1 ? "└" : "├";
      const sign = e.amount > 0 ? "+" : "";
      lines.push(`${branch} ${sign}${fmtToken(e.amount)} · ${escapeHtml(e.note || e.type)}`);
    });
    await sendText(chatId, lines.join("\n"));
  }

  async function doKode(chatId, userId) {
    await ensureUser(userId);
    const code = String(Math.floor(100000 + Math.random() * 900000));
    await store.setKv(`aiverse:pair:${code}`, String(userId), 900);
    await sendText(chatId, [
      "<b>Kode pairing AfiStore</b>",
      `├ <code>${code}</code>`,
      "└ Berlaku 15 menit, masukkan di checkout AfiStore",
    ].join("\n"));
  }

  // API worker untuk dapur produksi di komputer Muse. Dilindungi
  // STUDIO_WORKER_SECRET; tanpa secret ini endpoint menolak semua.
  async function handleStudioApi({ secret, action, jobId, status, note, resultFileId, resultTitle, resultSize } = {}) {
    if (!studioWorkerSecret) {
      return { status: 503, body: { ok: false, error: "STUDIO_WORKER_SECRET belum diisi" } };
    }
    const given = Buffer.from(String(secret || ""), "utf8");
    const expected = Buffer.from(studioWorkerSecret, "utf8");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return { status: 401, body: { ok: false, error: "secret worker tidak cocok" } };
    }
    if (action === "list") {
      let jobs = await sortedJobs();
      if (status) jobs = jobs.filter((j) => j.status === status);
      return { status: 200, body: { ok: true, version: VERSION, jobs } };
    }
    if (action === "get") {
      const job = jobId ? await store.getJob(String(jobId)) : null;
      if (!job) return { status: 404, body: { ok: false, error: "Job tidak ketemu" } };
      return { status: 200, body: { ok: true, job } };
    }
    if (action === "update") {
      const job = jobId ? await store.getJob(String(jobId)) : null;
      if (!job) return { status: 404, body: { ok: false, error: "Job tidak ketemu" } };
      if (status && !STUDIO_STATUSES.includes(status)) {
        return { status: 400, body: { ok: false, error: `Status harus salah satu: ${STUDIO_STATUSES.join(", ")}` } };
      }
      const before = job.status;
      const beforeResultFileId = job.resultFileId || null;
      if (status) job.status = status;
      // Timer token klien: jalan saat worker mulai mengerjakan
      // (dibedah/naskah/voice/editing), berhenti saat preview/gagal.
      if (["dibedah", "naskah", "voice", "editing"].includes(status) && !job.workStartedAt) {
        job.workStartedAt = new Date().toISOString();
      }
      if (["preview", "gagal", "selesai"].includes(status) && job.workStartedAt) {
        job.workSeconds = (job.workSeconds || 0)
          + Math.max(0, Math.round((Date.now() - Date.parse(job.workStartedAt)) / 1000));
        job.workStartedAt = null;
      }
      if (status === "gagal") await refundHold(job, "Job gagal, hold token kembali penuh");
      if (status === "selesai" && job.ownerId) await settleCharge(job);
      if (note != null) job.workerNote = String(note).slice(0, 500);
      if (resultFileId != null) job.resultFileId = String(resultFileId);
      if (resultTitle != null) job.resultTitle = String(resultTitle).slice(0, 160);
      if (resultSize != null) job.resultSize = Number(resultSize) || null;
      job.updatedAt = new Date().toISOString();
      await store.putJob(job);
      const resultChanged = resultFileId != null && String(resultFileId) !== beforeResultFileId;
      if (status === "preview" && job.resultFileId && (status !== before || resultChanged)) {
        // Sama seperti hasil balik channel: video + tombol Setujui/Revisi.
        await notifyStudioPreview(job);
      } else if (status && status !== before) {
        await notifyAdmins(studioJobText(job, `Studio: ${studioStatusLabel(status)}`)).catch(() => {});
        if (job.ownerId && status === "gagal") {
          await sendText(job.ownerId, [
            "<b>Produksi gagal</b>",
            `├ ${escapeHtml(job.title)}`,
            "└ Token yang ditahan sudah kembali penuh",
          ].join("\n")).catch(() => {});
        }
        if (status === "selesai" && job.resultFileId) {
          const targets = job.ownerId ? [job.ownerId] : [...adminIds];
          for (const target of targets) {
            await sendStudioResultVideo(target, job);
          }
        }
      }
      return { status: 200, body: { ok: true, job } };
    }
    return { status: 400, body: { ok: false, error: "Aksi tidak dikenal" } };
  }

  // Sinyal publik Studio untuk watcher di komputer Muse: hanya ID job
  // antrean/revisi, ID + jadwal + platform job yang menunggu penjadwalan,
  // dan hitungan status, tanpa judul, fileId, caption, atau data pribadi
  // apa pun. Tanpa secret karena isinya memang aman.
  async function handleStudioSignal() {
    const jobs = await store.allJobs();
    const oldestFirst = [...jobs]
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    const counts = {
      total: jobs.length, antrean: 0, preview: 0, revisi: 0,
      disetujui: 0, jadwal: 0, selesai: 0, gagal: 0,
    };
    for (const job of jobs) {
      if (Object.hasOwn(counts, job.status) && job.status !== "total") counts[job.status]++;
    }
    return {
      status: 200,
      body: {
        ok: true,
        version: VERSION,
        antrean: oldestFirst.filter((j) => j.status === "antrean").map((j) => j.id),
        revisi: oldestFirst.filter((j) => j.status === "revisi").map((j) => j.id),
        jadwal: oldestFirst
          .filter((j) => j.status === "jadwal")
          .map((j) => ({
            id: j.id,
            scheduleAt: j.scheduleAt || null,
            platforms: Array.isArray(j.platforms) ? j.platforms : [],
          })),
        counts,
      },
    };
  }

  // Perintah jadwal admin bahasa biasa sesudah preview disetujui.
  // Dikenali sebelum chat AI generik supaya "Jadwal hari selasa jam 11
  // pagi di 3 platform" benar-benar menjadwalkan, bukan dijawab AI.
  async function doScheduleCommand(chatId, userId, intent) {
    if (!isAdmin(userId)) {
      await sendText(chatId, "Perintah jadwal ini khusus admin.");
      return;
    }
    const jobs = await store.allJobs();
    const job = jobs
      .filter((j) => j.status === "disetujui")
      .sort((a, b) => String(b.updatedAt || b.createdAt)
        .localeCompare(String(a.updatedAt || a.createdAt)))[0];
    if (!job) {
      await sendText(chatId, [
        "<b>Jadwal Studio</b>",
        "└ tidak ada hasil yang menunggu jadwal — setujui preview-nya dulu ya",
      ].join("\n"));
      return;
    }
    job.status = "jadwal";
    job.scheduleAt = intent.scheduleAt;
    job.platforms = intent.platforms;
    job.updatedAt = new Date().toISOString();
    await store.putJob(job);
    await sendText(chatId, [
      "<b>Jadwal Studio diterima</b>",
      `├ ${escapeHtml(job.resultTitle || job.title)}`,
      `├ ${escapeHtml(intent.label)}`,
      `├ Platform: ${escapeHtml(intent.platformLabel)}`,
      `├ ID: <code>${escapeHtml(job.id)}</code>`,
      "└ status: menunggu penjadwalan",
    ].join("\n"));
  }

  async function doAi(chatId, userId, text) {
    if (parseFeatureIntent(text)) {
      await sendText(chatId, helpText);
      return;
    }
    if (rateLimited(`ai:${userId}`, 10)) {
      await sendText(chatId, "Pelan-pelan ya, batas chat AI 10 pesan per menit. Coba lagi sebentar.");
      return;
    }
    await tg("sendChatAction", { chat_id: chatId, action: "typing" }).catch(() => {});
    // AI gratis bisa lambat puluhan detik: beri tanda hidup, lalu ubah
    // pesan ini menjadi jawabannya.
    const placeholder = await tg("sendMessage", { chat_id: chatId, text: "Aiverse lagi mikir..." })
      .catch(() => null);
    let history = [];
    try {
      const raw = await store.getKv(HIST_PREFIX + userId);
      if (raw) history = JSON.parse(raw).slice(-6);
    } catch { history = []; }
    try {
      const answer = await askAi(env, fetchImpl, history, text);
      const next = [...history, { role: "user", content: text }, { role: "assistant", content: answer }].slice(-6);
      await store.setKv(HIST_PREFIX + userId, JSON.stringify(next), 86400).catch(() => {});
      // Markdown ringan AI diubah ke HTML Telegram; bila Telegram
      // menolak formatnya, kirim ulang polos.
      const finalText = mdToHtml(answer.slice(0, 4000));
      const plainText = answer.slice(0, 4000);
      if (placeholder?.message_id) {
        await tg("editMessageText", {
          chat_id: chatId,
          message_id: placeholder.message_id,
          text: finalText,
          parse_mode: "HTML",
        }).catch(() => tg("editMessageText", {
          chat_id: chatId,
          message_id: placeholder.message_id,
          text: plainText,
        })).catch(() => tg("sendMessage", { chat_id: chatId, text: plainText }));
      } else {
        await tg("sendMessage", { chat_id: chatId, text: finalText, parse_mode: "HTML" })
          .catch(() => tg("sendMessage", { chat_id: chatId, text: plainText }));
      }
    } catch (err) {
      const failText = `Maaf, otak AI lagi tidak bisa dihubungi (${err.message}). Fitur /cari file tetap jalan.`;
      if (placeholder?.message_id) {
        await tg("editMessageText", {
          chat_id: chatId,
          message_id: placeholder.message_id,
          text: failText,
        }).catch(() => sendText(chatId, escapeHtml(failText)));
      } else {
        await sendText(chatId, escapeHtml(failText));
      }
    }
  }

  const helpText = [
    "<b>Aiverse</b>",
    "Assistant Intelligent Multiverse",
    "",
    "<b>Downloader</b>",
    "├ /downloader — unduh YouTube/TikTok (beta admin)",
    "├ /katalog — Mini App katalog gudang",
    "├ /cari &lt;judul&gt; — cari file",
    "├ /list — file terbaru",
    "└ bahasa biasa: <i>carikan avengers 480</i>",
    "",
    "<b>AI</b>",
    "├ ketik bebas — tanya AI",
    "├ /ai &lt;pertanyaan&gt;",
    "└ /lupa — hapus ingatan",
    "",
    "<b>Modder</b>",
    "├ /modder — bedah APK pakai REA (beta admin)",
    "└ kirim APK maks 20 MB, hasil + opsi lanjutan balik ke chat",
    "",
    "<b>Studio</b>",
    "├ /studio — menu produksi konten",
    "├ /antrean — antrean saya (admin: semua)",
    "├ /hasil — video hasil terakhir",
    "├ /saldo — saldo token, /riwayat — riwayat token",
    "├ /kode — kode pairing AfiStore",
    "├ klien beta: kirim rekaman + caption ke chat ini",
    "└ preview hasil: tombol Setujui/Revisi",
    "",
    "<b>Lainnya</b>",
    "└ /myid — ID Telegram",
    "",
    "Catatan: AI gratis bisa memakai chat untuk pelatihan. Jangan kirim data sensitif.",
  ].join("\n");

  // Setiap /start dibuka foto PP bot sendiri. Foto diambil langsung
  // dari Telegram, jadi PP diganti di BotFather tampilannya ikut berubah.
  // Cache 10 menit per instance supaya tidak memanggil API tiap /start.
  let botPhotoCache = { fileId: null, at: 0 };
  async function botPhotoFileId() {
    if (env.START_PHOTO_FILE_ID) return env.START_PHOTO_FILE_ID;
    if (botPhotoCache.fileId && Date.now() - botPhotoCache.at < 600000) {
      return botPhotoCache.fileId;
    }
    const botId = Number(String(token).split(":")[0]);
    if (!botId) return null;
    const result = await tg("getUserProfilePhotos", { user_id: botId, limit: 1 });
    const sizes = result?.photos?.[0] || [];
    const fileId = sizes.length ? sizes[sizes.length - 1].file_id : null;
    if (fileId) botPhotoCache = { fileId, at: Date.now() };
    return fileId;
  }

  const miniAppUrl = env.MINIAPP_URL
    || (env.PUBLIC_URL ? `${String(env.PUBLIC_URL).replace(/\/+$/, "")}/api/app` : DEFAULT_MINIAPP_URL);

  const catalogButton = () => ({ text: "Buka Katalog", web_app: { url: miniAppUrl } });

  // ---------- Downloader YouTube/TikTok (v0.5.1 beta admin) ----------
  // Vercel hanya pintu depan: validasi admin, antrean Upstash, dan
  // pengiriman hasil ke Telegram. Mesin yt-dlp ada di worker VM Muse
  // dan berbicara lewat /api/dl-worker ber-secret. Hasil file dikirim
  // worker sebagai potongan (chunk) <=3 MB ke Upstash lewat endpoint
  // itu, lalu dirakit di sini dan diupload ke Telegram memakai token
  // bot yang memang hanya ada di Vercel. file_id hasil disimpan cache.

  const DL_ACTIVE = ["antrean", "probe", "unduh", "kirim"];
  // Job aktif yang tidak bergerak selama ini dianggap yatim (worker
  // mati/diganti di tengah jalan, mis. VM Muse diganti runtime) dan
  // boleh diambil ulang worker berikutnya. Worker yang sehat mengirim
  // heartbeat tiap 20 detik, jadi job yang sedang jalan tidak pernah
  // setua ini. Kejadian 27 Des 2026: job unduh nyangkut 0% selamanya
  // karena list hanya mengembalikan status "antrean".
  const DL_STALE_MS = 90 * 1000;
  const dlIsStaleActive = (job) => ["probe", "unduh", "kirim"].includes(job.status)
    && Date.now() - Date.parse(job.updatedAt || job.createdAt || 0) > DL_STALE_MS;
  const dlChunkKey = (jobId, index) => `aiverse:dl:chunk:${jobId}:${index}`;

  async function dlJobsAll() {
    const flat = await store.hashAll(DL_JOBS_KEY);
    const jobs = [];
    for (let i = 1; i < flat.length; i += 2) {
      try { jobs.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
    }
    return jobs.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }
  async function dlJobGet(id) {
    const raw = id ? await store.hashGet(DL_JOBS_KEY, String(id)) : null;
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  async function dlJobPut(job) {
    job.updatedAt = new Date().toISOString();
    await store.hashPut(DL_JOBS_KEY, job.id, JSON.stringify(job));
    return job;
  }
  async function dlCacheGet(key) {
    const raw = await store.hashGet(DL_CACHE_KEY, key).catch(() => null);
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  function dlCaption(job) {
    const rows = [
      `${DL_PLATFORM_LABEL[job.platform] || job.platform} • ${job.formatLabel || ""}`,
      `Ukuran: ${formatSize(job.resultSize)}`,
      "Aiverse Downloader",
    ];
    const lines = [`<b>${escapeHtml(job.probe?.title || job.title || "Media")}</b>`];
    rows.forEach((row, i) => lines.push(`${i === rows.length - 1 ? "└" : "├"} ${escapeHtml(row)}`));
    return lines.join("\n");
  }

  // Kirim hasil dari cache file_id (instan, tanpa unduh ulang).
  async function dlSendCached(chatId, job, cache) {
    const method = job.mode === "audio" ? "sendAudio" : "sendVideo";
    const field = job.mode === "audio" ? "audio" : "video";
    try {
      await tg(method, {
        chat_id: chatId, [field]: cache.fileId,
        caption: dlCaption(job), parse_mode: "HTML",
        ...(job.mode === "video" ? { supports_streaming: true } : {}),
      });
    } catch {
      await tg("sendDocument", {
        chat_id: chatId, document: cache.fileId,
        caption: dlCaption(job), parse_mode: "HTML",
      });
    }
  }

  // Upload file hasil rakitan chunk ke Telegram (multipart), simpan
  // file_id ke cache, lalu file yang sama terkirim ke pengguna.
  async function dlDeliverBuffer(job, buffer, fileName) {
    const method = job.mode === "audio" ? "sendAudio" : "sendVideo";
    const field = job.mode === "audio" ? "audio" : "video";
    const form = new FormData();
    form.append("chat_id", String(job.ownerId));
    form.append("caption", dlCaption(job));
    form.append("parse_mode", "HTML");
    if (job.mode === "video") form.append("supports_streaming", "true");
    form.append(field, new Blob([buffer]), fileName);
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST", body: form,
    });
    const data = await res.json().catch(() => ({}));
    if (!data.ok) {
      throw new Error(`Telegram ${method} gagal: ${data.description || res.status}`);
    }
    const msg = data.result || {};
    const media = msg.video || msg.audio || msg.document || {};
    return media.file_id || null;
  }

  // API Mini App tab Downloader. Fase 1 khusus admin.
  async function handleDownload({ initData, action, url, jobId, mode, formatId } = {}) {
    const user = validateInitData(initData, token);
    if (!user) return { status: 401, body: { ok: false, error: "initData tidak sah, buka dari Telegram" } };
    const userId = Number(user.id);
    if (!isAdmin(userId)) {
      return { status: 403, body: { ok: false, error: "Downloader masih beta khusus admin" } };
    }
    if (!downloaderWorkerSecret) {
      return { status: 503, body: { ok: false, error: "Engine downloader belum disambungkan (DOWNLOADER_WORKER_SECRET kosong)" } };
    }
    if (action === "history") {
      const jobs = (await dlJobsAll())
        .filter((j) => String(j.ownerId) === String(userId) && j.kind === "download")
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .slice(0, 8);
      return { status: 200, body: { ok: true, version: VERSION, history: jobs.map(publicDlJob) } };
    }
    if (action === "status") {
      const job = await dlJobGet(jobId);
      if (!job || String(job.ownerId) !== String(userId)) {
        return { status: 404, body: { ok: false, error: "Job tidak ketemu" } };
      }
      // Job aktif yang tidak bergerak >30 menit dianggap macet (worker mati).
      if (DL_ACTIVE.includes(job.status)
        && Date.now() - Date.parse(job.updatedAt || job.createdAt) > 30 * 60 * 1000) {
        job.status = "gagal";
        job.error = "Worker tidak merespons, coba lagi ya";
        await dlJobPut(job);
      }
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    if (action === "probe" || action === "download") {
      if (rateLimited(`dl:${userId}`, 20)) {
        return { status: 429, body: { ok: false, error: "Terlalu cepat, tunggu sebentar ya" } };
      }
      const jobs = await dlJobsAll();
      const active = jobs.filter((j) => DL_ACTIVE.includes(j.status));
      if (active.length >= DL_QUEUE_MAX) {
        return { status: 429, body: { ok: false, error: "Antrean downloader penuh, coba lagi nanti" } };
      }
      if (active.some((j) => String(j.ownerId) === String(userId))) {
        return { status: 429, body: { ok: false, error: "Satu job aktif dulu ya, tunggu yang berjalan selesai" } };
      }
    }
    if (action === "probe") {
      const parsed = parseMediaUrl(url);
      if (!parsed) {
        return { status: 400, body: { ok: false, error: "Link harus YouTube atau TikTok yang valid" } };
      }
      const job = {
        id: `dl-${randomUUID().slice(0, 8)}`,
        kind: "probe", ownerId: String(userId),
        platform: parsed.platform, videoId: parsed.videoId, url: parsed.url,
        status: "antrean", progress: 0, step: "Menunggu worker",
        createdAt: new Date().toISOString(),
      };
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    if (action === "download") {
      const probeJob = await dlJobGet(jobId);
      if (!probeJob || String(probeJob.ownerId) !== String(userId)
        || probeJob.kind !== "probe" || probeJob.status !== "siap" || !probeJob.probe) {
        return { status: 400, body: { ok: false, error: "Ambil info media dulu ya" } };
      }
      const format = findDlFormat(mode, formatId);
      const choice = (probeJob.probe.formats?.[mode] || []).find((f) => f.id === formatId);
      if (!format || !choice?.available) {
        return { status: 400, body: { ok: false, error: "Format itu tidak tersedia untuk media ini" } };
      }
      if (choice.size && choice.size > DL_MAX_BYTES) {
        return { status: 400, body: { ok: false, error: "Ukuran format ini melewati batas kirim Telegram 48 MB, pilih kualitas lebih kecil" } };
      }
      const videoId = probeJob.probe.videoId || probeJob.videoId;
      const cacheKey = dlCacheKey(probeJob.platform, videoId, mode, formatId);
      const job = {
        id: `dl-${randomUUID().slice(0, 8)}`,
        kind: "download", ownerId: String(userId),
        platform: probeJob.platform, videoId, url: probeJob.url,
        mode, formatId, formatLabel: format.label, maxRes: format.maxRes,
        title: probeJob.probe.title, probe: probeJob.probe, cacheKey,
        status: "antrean", progress: 0, step: "Menunggu worker",
        createdAt: new Date().toISOString(),
      };
      const cache = await dlCacheGet(cacheKey);
      if (cache?.fileId) {
        job.resultSize = cache.size || choice.size || null;
        try {
          await dlSendCached(userId, job, cache);
          job.status = "selesai"; job.progress = 100; job.step = "Terkirim dari cache";
        } catch {
          job.status = "antrean"; job.step = "Cache gagal, unduh ulang";
        }
      }
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    return { status: 400, body: { ok: false, error: "Aksi tidak dikenal" } };
  }

  // API worker downloader di VM Muse. Wajib secret yang sama dengan
  // env DOWNLOADER_WORKER_SECRET; tanpa secret endpoint menolak semua.
  async function handleDownloadWorker({ secret, action, jobId, status, progress, step,
    error, probe, chunkIndex, chunkTotal, chunkData, fileName, fileSize } = {}) {
    if (!downloaderWorkerSecret) {
      return { status: 503, body: { ok: false, error: "DOWNLOADER_WORKER_SECRET belum diisi" } };
    }
    const given = Buffer.from(String(secret || ""), "utf8");
    const expected = Buffer.from(downloaderWorkerSecret, "utf8");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return { status: 401, body: { ok: false, error: "secret worker tidak cocok" } };
    }
    if (action === "list") {
      const jobs = (await dlJobsAll())
        .filter((j) => j.status === "antrean" || dlIsStaleActive(j));
      return { status: 200, body: { ok: true, version: VERSION, jobs } };
    }
    const job = await dlJobGet(jobId);
    if (!job) return { status: 404, body: { ok: false, error: "Job tidak ketemu" } };
    if (action === "heartbeat") {
      // Tanda worker masih hidup mengerjakan job ini; hanya menyegarkan
      // updatedAt supaya job tidak dianggap yatim dan diambil ulang.
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    if (action === "claim") {
      if (job.status !== "antrean" && !dlIsStaleActive(job)) {
        return { status: 409, body: { ok: false, error: "Job sudah diambil worker lain" } };
      }
      job.status = job.kind === "probe" ? "probe" : "unduh";
      job.progress = 0;
      job.error = null;
      job.step = job.kind === "probe" ? "Mengambil info media" : "Mengunduh media";
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job } };
    }
    if (action === "update") {
      if (progress != null) job.progress = Math.max(0, Math.min(100, Number(progress) || 0));
      if (step != null) job.step = String(step).slice(0, 120);
      if (status === "gagal") {
        job.status = "gagal";
        job.error = String(error || "Gagal, coba lagi ya").slice(0, 300);
      }
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    if (action === "probe-done") {
      const normalized = normalizeProbe(probe, job.platform);
      if (!normalized) {
        job.status = "gagal";
        job.error = "Info media tidak terbaca";
        await dlJobPut(job);
        return { status: 200, body: { ok: true, job: publicDlJob(job) } };
      }
      if (normalized.duration && normalized.duration > DL_MAX_DURATION_SEC) {
        job.status = "gagal";
        job.error = "Durasi melewati batas beta 60 menit";
        job.probe = normalized;
        await dlJobPut(job);
        return { status: 200, body: { ok: true, job: publicDlJob(job) } };
      }
      job.probe = normalized;
      job.videoId = normalized.videoId || job.videoId;
      job.status = "siap"; job.progress = 100; job.step = "Pilih format";
      await dlJobPut(job);
      return { status: 200, body: { ok: true, job: publicDlJob(job) } };
    }
    if (action === "chunk") {
      const index = Number(chunkIndex);
      const total = Number(chunkTotal);
      if (!Number.isInteger(index) || !Number.isInteger(total)
        || index < 0 || total < 1 || total > 24 || index >= total
        || typeof chunkData !== "string" || chunkData.length > 4_500_000) {
        return { status: 400, body: { ok: false, error: "Chunk tidak valid" } };
      }
      await store.setKv(dlChunkKey(job.id, index), chunkData, 3600);
      job.status = "kirim";
      job.progress = 90 + Math.round(((index + 1) / total) * 9);
      job.step = "Mengirim ke Telegram";
      await dlJobPut(job);
      return { status: 200, body: { ok: true, received: index + 1, total } };
    }
    if (action === "finalize") {
      const total = Number(chunkTotal);
      if (!Number.isInteger(total) || total < 1 || total > 24) {
        return { status: 400, body: { ok: false, error: "Jumlah chunk tidak valid" } };
      }
      const parts = [];
      for (let i = 0; i < total; i++) {
        const raw = await store.getKv(dlChunkKey(job.id, i));
        if (!raw) return { status: 400, body: { ok: false, error: `Chunk ${i} hilang` } };
        parts.push(Buffer.from(raw, "base64"));
      }
      const buffer = Buffer.concat(parts);
      if (buffer.length > DL_MAX_BYTES) {
        job.status = "gagal";
        job.error = "Hasil melewati batas kirim Telegram 48 MB";
        await dlJobPut(job);
        return { status: 400, body: { ok: false, error: job.error } };
      }
      job.resultSize = Number(fileSize) || buffer.length;
      try {
        const fileId = await dlDeliverBuffer(job, buffer,
          String(fileName || "aiverse-media.mp4").slice(0, 120));
        if (fileId && job.cacheKey) {
          await store.hashPut(DL_CACHE_KEY, job.cacheKey, JSON.stringify({
            fileId, size: job.resultSize, title: job.title, at: new Date().toISOString(),
          }));
        }
        job.status = "selesai"; job.progress = 100; job.step = "Terkirim ke chat";
      } catch (err) {
        job.status = "gagal";
        job.error = `Gagal kirim ke Telegram: ${String(err.message || err).slice(0, 200)}`;
      } finally {
        for (let i = 0; i < total; i++) {
          await store.delKv(dlChunkKey(job.id, i)).catch(() => {});
        }
      }
      await dlJobPut(job);
      return { status: 200, body: { ok: job.status === "selesai", job: publicDlJob(job) } };
    }
    return { status: 400, body: { ok: false, error: "Aksi tidak dikenal" } };
  }

  // ---------- katalog Mini App ----------

  // Bentuk aman untuk katalog: tanpa fileId/fileUniqueId/source chat.
  function publicCatalogItem(file) {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return {
      id: file.id,
      title: displayTitle(file),
      category: guessCategory(file),
      kind: file.kind || "document",
      quality: file.quality || null,
      size: file.size || null,
      sizeText: formatSize(file.size),
      duration: file.duration || null,
      durationText: formatDuration(file.duration),
      indexedAt: file.indexedAt || null,
      poster: file.thumbFileId
        ? `/api/thumb?f=${encodeURIComponent(file.id)}&exp=${exp}&sig=${signThumb(file.id, exp, token)}`
        : null,
    };
  }

  async function handleCatalog({ initData, action, fileId, title } = {}) {
    const user = validateInitData(initData, token);
    if (!user) return { status: 401, body: { ok: false, error: "initData tidak sah, buka katalog dari Telegram" } };
    const userId = Number(user.id);
    if (action === "list") {
      const files = (await store.allFiles())
        .sort((a, b) => String(b.indexedAt).localeCompare(String(a.indexedAt)));
      return {
        status: 200,
        body: { ok: true, version: VERSION, categories: CATEGORIES, files: files.map(publicCatalogItem) },
      };
    }
    if (action === "send") {
      if (rateLimited(`catalog-send:${userId}`, 10)) {
        return { status: 429, body: { ok: false, error: "Terlalu cepat, tunggu sebentar ya" } };
      }
      const file = fileId ? await store.getFile(String(fileId)) : null;
      if (!file) return { status: 404, body: { ok: false, error: "File sudah tidak ada di gudang" } };
      try {
        await deliverFile(userId, file);
      } catch {
        return { status: 502, body: { ok: false, error: "Gagal mengirim file, pastikan kamu sudah pernah /start ke bot ini" } };
      }
      return { status: 200, body: { ok: true, sent: displayTitle(file) } };
    }
    if (action === "studio") {
      const me = await ensureUser(userId,
        [user.first_name, user.last_name].filter(Boolean).join(" "));
      const balance = await store.getNumber(balanceKey(userId));
      const hold = await store.getNumber(holdKey(userId));
      const jobs = await jobsFor(userId);
      const ledgerEntries = (await store.ledgerFor(userId)).slice(0, 10);
      return {
        status: 200,
        body: {
          ok: true, version: VERSION,
          beta: Boolean(me?.beta), banned: Boolean(me?.banned),
          clientMode: Boolean(me?.clientMode), isAdmin: isAdmin(userId),
          balance, hold, videosLeft: Math.floor(balance / TOKEN_MIN_JOB),
          tokenPerVideo: TOKEN_MIN_JOB,
          jobs: jobs.slice(0, 10).map((j) => ({
            id: j.id, title: j.resultTitle || j.title, status: j.status,
            statusLabel: studioStatusLabel(j.status),
            voice: j.ownerId ? (j.voice || "cowo") : null,
            mine: String(j.ownerId) === String(userId),
            chargedTokens: j.chargedTokens || null,
            createdAt: j.createdAt,
          })),
          ledger: ledgerEntries.map((e) => ({
            type: e.type, amount: e.amount, note: e.note, at: e.at,
          })),
        },
      };
    }
    if (action === "request") {
      const wanted = String(title || "").trim().slice(0, 120);
      if (wanted.length < 2) return { status: 400, body: { ok: false, error: "Tulis judul yang dicari dulu" } };
      if (rateLimited(`catalog-request:${userId}`, 3, 3600000)) {
        return { status: 429, body: { ok: false, error: "Batas request tercapai, coba lagi nanti" } };
      }
      if (!adminIds.size) return { status: 503, body: { ok: false, error: "Admin belum terdaftar" } };
      const who = [user.first_name, user.last_name].filter(Boolean).join(" ")
        + (user.username ? ` (@${user.username})` : "");
      const text = [
        "<b>Request file Aiverse</b>",
        `├ Judul: ${escapeHtml(wanted)}`,
        `├ Dari: ${escapeHtml(who || "pengguna")} (<code>${userId}</code>)`,
        "└ lewat Mini App katalog",
      ].join("\n");
      let delivered = 0;
      for (const adminId of adminIds) {
        try { await sendText(adminId, text); delivered++; } catch { /* admin lain tetap dicoba */ }
      }
      if (!delivered) return { status: 502, body: { ok: false, error: "Request gagal diteruskan ke admin" } };
      return { status: 200, body: { ok: true, requested: wanted } };
    }
    return { status: 400, body: { ok: false, error: "Aksi tidak dikenal" } };
  }

  // Telegram kadang melayani unduhan file sebagai octet-stream;
  // tebak tipe gambar dari ekstensi file_path supaya <img> senang.
  function imageContentType(res, filePath) {
    const fromHeader = res.headers?.get?.("content-type") || "";
    if (fromHeader.startsWith("image/")) return fromHeader;
    const ext = String(filePath || "").split(".").pop().toLowerCase();
    return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
      webp: "image/webp", gif: "image/gif" }[ext] || "image/jpeg";
  }

  // Proxy poster: ambil thumbnail dari Telegram di server, token bot
  // tidak pernah keluar ke klien.
  async function serveThumb({ f, exp, sig } = {}) {
    if (!verifyThumb(f, exp, sig, token)) return null;
    const file = await store.getFile(String(f));
    if (!file?.thumbFileId) return null;
    const info = await tg("getFile", { file_id: file.thumbFileId });
    if (!info?.file_path) return null;
    const res = await fetchImpl(`https://api.telegram.org/file/bot${token}/${info.file_path}`);
    if (!res.ok) return null;
    const buffer = Buffer.from(await res.arrayBuffer());
    const contentType = imageContentType(res, info.file_path);
    return { buffer, contentType };
  }

  // Avatar Mini App: PP bot asli diambil dari Telegram di server
  // (pola sama seperti /start), dilayani /api/avatar. Token bot tidak
  // pernah keluar ke klien. Cache 10 menit per instance; gagal ambil
  // mengembalikan null supaya frontend memakai logo gradasi cadangan.
  let avatarCache = { buffer: null, contentType: null, at: 0 };
  async function serveAvatar() {
    if (avatarCache.buffer && Date.now() - avatarCache.at < 600000) {
      return { buffer: avatarCache.buffer, contentType: avatarCache.contentType };
    }
    try {
      const fileId = await botPhotoFileId();
      if (!fileId) return null;
      const info = await tg("getFile", { file_id: fileId });
      if (!info?.file_path) return null;
      const res = await fetchImpl(`https://api.telegram.org/file/bot${token}/${info.file_path}`);
      if (!res.ok) return null;
      const buffer = Buffer.from(await res.arrayBuffer());
      if (!buffer.length) return null;
      const contentType = imageContentType(res, info.file_path);
      avatarCache = { buffer, contentType, at: Date.now() };
      return { buffer, contentType };
    } catch {
      return null;
    }
  }

  async function sendStart(chatId) {
    const caption =
      "<b>Aiverse</b>\nAssistant Intelligent Multiverse\n\n" +
      "├ /katalog — Mini App katalog\n" +
      "├ /cari &lt;judul&gt; — cari file\n" +
      "├ /list — file terbaru\n" +
      "├ /studio — produksi konten dari rekaman\n" +
      "├ /saldo — saldo token Studio\n" +
      "└ ketik bebas — tanya AI";
    const reply_markup = {
      inline_keyboard: [
        [catalogButton()],
        [
          { text: "File Terbaru", callback_data: "menu:list" },
          { text: "Bantuan", callback_data: "menu:help" },
        ],
      ],
    };
    try {
      const photo = await botPhotoFileId();
      if (!photo) throw new Error("bot belum punya foto profil");
      await tg("sendPhoto", {
        chat_id: chatId,
        photo,
        caption,
        parse_mode: "HTML",
        reply_markup,
      });
    } catch {
      // Foto gagal diambil: /start tetap dijawab teks biasa.
      botPhotoCache = { fileId: null, at: 0 };
      await sendText(chatId, caption, { reply_markup });
    }
  }

  // ---------- Mode Modder (v0.6.0 beta admin) ----------
  // Admin kirim APK sebagai dokumen (maks 20 MB, batas getFile bot),
  // job masuk antrean Upstash, watcher membangunkan Muse di VM yang
  // membongkar APK dengan skill REA (1 part = 1 target + 1 pertanyaan).
  // Hasil balik ke Telegram lewat API worker ber-secret yang sama
  // dengan Downloader; laporan teks atau file hasil (chunk) selalu
  // disertai tombol opsi lanjutan sampai admin menekan Selesai.

  const MODDER_ACTIVE = ["antrean", "dibedah", "menunggu-detail"];
  const modderChunkKey = (jobId, index) => `aiverse:modder:chunk:${jobId}:${index}`;
  const modderResultKey = (jobId, index) => `aiverse:modder:result:${jobId}:${index}`;

  async function modderJobsAll() {
    const flat = await store.hashAll(MODDER_JOBS_KEY);
    const jobs = [];
    for (let i = 1; i < flat.length; i += 2) {
      try { jobs.push(JSON.parse(flat[i])); } catch { /* lewati entri rusak */ }
    }
    return jobs.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }
  async function modderJobGet(id) {
    const raw = id ? await store.hashGet(MODDER_JOBS_KEY, String(id)) : null;
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }
  async function modderJobPut(job) {
    job.updatedAt = new Date().toISOString();
    await store.hashPut(MODDER_JOBS_KEY, job.id, JSON.stringify(job));
    return job;
  }

  function modderOptionsKeyboard(jobId) {
    const rows = [];
    for (let i = 0; i < MODDER_OPTIONS.length; i += 2) {
      rows.push(MODDER_OPTIONS.slice(i, i + 2).map((o) => ({
        text: o.label, callback_data: `modder:${o.id}:${jobId}`,
      })));
    }
    return { inline_keyboard: rows };
  }

  function modderJobText(job, heading) {
    const rows = [
      `File: ${job.fileName || "tanpa nama"} (${formatSize(job.fileSize)})`,
      `Tugas: ${job.taskLabel || job.task}`,
      `Status: ${job.status}`,
      `ID: ${job.id}`,
    ];
    if (job.detail) rows.splice(2, 0, `Detail: ${job.detail}`);
    const lines = [`<b>${escapeHtml(heading)}</b>`];
    rows.forEach((row, i) => lines.push(`${i === rows.length - 1 ? "└" : "├"} ${escapeHtml(row)}`));
    return lines.join("\n");
  }

  async function queueModderMessage(message) {
    return queueModderFile(extractFile(message), message.caption || "",
      String(message.from.id), message.chat.id);
  }

  // APK bisa masuk dari chat bot langsung atau channel Studio Storage;
  // dua-duanya job Modder, bukan antrean konten Studio.
  async function queueModderFile(file, caption, ownerId, chatId, viaChannel = false) {
    if (!file || !isApkFile(file)) return false;
    if (!viaChannel && file.size && file.size > MODDER_MAX_APK_BYTES) {
      await sendText(chatId, [
        "<b>Mode Modder</b>",
        `├ APK ini ${formatSize(file.size)}, bot hanya bisa mengunduh sampai 20 MB`,
        "└ Kirim APK yang lebih kecil, atau upload ke channel storage lalu kabari Muse",
      ].join("\n"));
      return true;
    }
    const jobs = await modderJobsAll();
    if (jobs.filter((j) => MODDER_ACTIVE.includes(j.status)).length >= MODDER_QUEUE_MAX) {
      await sendText(chatId, "<b>Mode Modder</b>\n└ Antrean bedah penuh, selesaikan job yang jalan dulu ya.");
      return true;
    }
    const job = {
      id: `mod-${randomUUID().replace(/-/g, "").slice(0, 10)}`,
      ownerId: String(ownerId),
      fileId: file.fileId,
      fileName: file.fileName || "aplikasi.apk",
      fileSize: file.size || null,
      task: "bedah-awal",
      taskLabel: "Bedah awal: inventaris, manifest, engine, izin, URL",
      detail: String(caption || "").trim().slice(0, 500) || null,
      status: "antrean",
      parts: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await modderJobPut(job);
    await sendText(chatId, modderJobText(job, "APK masuk antrean Modder")
      + "\n\nMuse membongkarnya dengan REA, laporan awal dikirim ke chat ini beserta pilihan lanjutan.");
    return true;
  }

  async function handleModderSignal() {
    const jobs = await modderJobsAll();
    const counts = { total: jobs.length, antrean: 0, dibedah: 0, laporan: 0, selesai: 0, gagal: 0 };
    for (const job of jobs) {
      if (Object.hasOwn(counts, job.status) && job.status !== "total") counts[job.status]++;
    }
    return {
      status: 200,
      body: {
        ok: true, version: VERSION,
        // updatedAt ikut supaya tugas lanjutan pada job yang sama
        // (tombol opsi) terdeteksi watcher sebagai pekerjaan baru.
        antrean: jobs.filter((j) => j.status === "antrean")
          .map((j) => ({ id: j.id, task: j.task, updatedAt: j.updatedAt })),
        counts,
      },
    };
  }

  // API worker Modder di VM Muse (otak Muse + skill REA).
  async function handleModderWorker({ secret, action, jobId, status, note,
    report, chunkIndex, chunkTotal, chunkData, fileName, caption } = {}) {
    if (!downloaderWorkerSecret) {
      return { status: 503, body: { ok: false, error: "DOWNLOADER_WORKER_SECRET belum diisi" } };
    }
    const given = Buffer.from(String(secret || ""), "utf8");
    const expected = Buffer.from(downloaderWorkerSecret, "utf8");
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
      return { status: 401, body: { ok: false, error: "secret worker tidak cocok" } };
    }
    if (action === "rescue-studio") {
      // APK yang terlanjur masuk antrean konten Studio dipindah jadi
      // job Modder; job Studio-nya ditutup supaya tidak diproduksi.
      const studioJob = await store.getJob(String(jobId || "")).catch(() => null);
      if (!studioJob) return { status: 404, body: { ok: false, error: "Job Studio tidak ketemu" } };
      const file = { kind: "document", fileId: studioJob.fileId,
        fileName: studioJob.fileName || studioJob.title, size: studioJob.size || null,
        mimeType: studioJob.mimeType || null };
      if (!isApkFile(file)) {
        return { status: 400, body: { ok: false, error: "Job Studio ini bukan APK", fileName: file.fileName || null, size: file.size || null, kind: studioJob.kind || null, title: studioJob.title || null } };
      }
      const ownerId = String([...adminIds][0] || "");
      const queued = await queueModderFile(file, studioJob.caption || studioJob.note || "",
        ownerId, ownerId, true);
      studioJob.status = "selesai";
      studioJob.note = "Dipindah ke Mode Modder (APK, bukan rekaman konten)";
      studioJob.updatedAt = new Date().toISOString();
      await store.putJob(studioJob);
      const jobs = await modderJobsAll();
      return { status: 200, body: { ok: queued, job: publicModderJob(jobs[jobs.length - 1]) } };
    }
    if (action === "list") {
      const jobs = (await modderJobsAll())
        .filter((j) => j.status === "antrean").map(publicModderJob);
      return { status: 200, body: { ok: true, version: VERSION, jobs } };
    }
    const job = await modderJobGet(jobId);
    if (!job) return { status: 404, body: { ok: false, error: "Job tidak ketemu" } };
    if (action === "claim") {
      if (job.status !== "antrean") {
        return { status: 409, body: { ok: false, error: "Job sudah diambil worker lain" } };
      }
      job.status = "dibedah";
      job.parts = (job.parts || 0) + 1;
      await modderJobPut(job);
      return { status: 200, body: { ok: true, job: publicModderJob(job) } };
    }
    if (action === "requeue") {
      job.status = "antrean";
      job.updatedAt = new Date().toISOString();
      await modderJobPut(job);
      return { status: 200, body: { ok: true, job: publicModderJob(job) } };
    }
    if (action === "prepare") {
      // Vercel mengunduh APK dari Telegram memakai token bot, lalu
      // memecahnya jadi chunk base64 di Upstash untuk diambil worker.
      const info = await tg("getFile", { file_id: job.fileId });
      const filePath = info?.file_path;
      if (!filePath) return { status: 502, body: { ok: false, error: "File APK tidak bisa diambil dari Telegram" } };
      const res = await fetchImpl(`https://api.telegram.org/file/bot${token}/${filePath}`);
      if (!res.ok) return { status: 502, body: { ok: false, error: `Unduh APK gagal ${res.status}` } };
      const buffer = Buffer.from(await res.arrayBuffer());
      if (buffer.length > MODDER_MAX_APK_BYTES) {
        return { status: 400, body: { ok: false, error: "APK melewati batas 20 MB" } };
      }
      const CHUNK = 3 * 1024 * 1024;
      const total = Math.max(1, Math.ceil(buffer.length / CHUNK));
      for (let i = 0; i < total; i++) {
        await store.setKv(modderChunkKey(job.id, i),
          buffer.subarray(i * CHUNK, (i + 1) * CHUNK).toString("base64"), 3600);
      }
      job.fileSize = buffer.length;
      job.sha256 = createHash("sha256").update(buffer).digest("hex");
      await modderJobPut(job);
      return { status: 200, body: { ok: true, total, size: buffer.length, sha256: job.sha256, fileName: job.fileName } };
    }
    if (action === "chunk-get") {
      const index = Number(chunkIndex);
      const data = Number.isInteger(index) && index >= 0
        ? await store.getKv(modderChunkKey(job.id, index)) : null;
      if (!data) return { status: 404, body: { ok: false, error: `Chunk ${index} hilang` } };
      return { status: 200, body: { ok: true, index, data } };
    }
    if (action === "chunk-clean") {
      const total = Number(chunkTotal) || 0;
      for (let i = 0; i < total; i++) await store.delKv(modderChunkKey(job.id, i)).catch(() => {});
      return { status: 200, body: { ok: true } };
    }
    if (action === "update") {
      if (status === "gagal") {
        job.status = "gagal";
        job.error = String(note || "Bedah gagal").slice(0, 300);
        await modderJobPut(job);
        await sendText(job.ownerId, modderJobText(job, "Bedah Modder gagal")
          + `\n\n${escapeHtml(job.error)}`).catch(() => {});
      } else if (note) {
        job.lastNote = String(note).slice(0, 300);
        await modderJobPut(job);
      }
      return { status: 200, body: { ok: true, job: publicModderJob(job) } };
    }
    if (action === "report") {
      const text = String(report || "").trim().slice(0, 3500);
      if (!text) return { status: 400, body: { ok: false, error: "Laporan kosong" } };
      job.status = "laporan";
      job.lastReportAt = new Date().toISOString();
      await modderJobPut(job);
      await sendText(job.ownerId,
        `<b>Hasil bedah Modder</b>\n├ ${escapeHtml(job.fileName)}\n└ ${escapeHtml(job.taskLabel || job.task)}\n\n${escapeHtml(text)}\n\nPilih lanjutan:`,
        { reply_markup: modderOptionsKeyboard(job.id) });
      return { status: 200, body: { ok: true, job: publicModderJob(job) } };
    }
    if (action === "result-chunk") {
      const index = Number(chunkIndex);
      const total = Number(chunkTotal);
      if (!Number.isInteger(index) || !Number.isInteger(total)
        || index < 0 || total < 1 || total > 24 || index >= total
        || typeof chunkData !== "string" || chunkData.length > 4_500_000) {
        return { status: 400, body: { ok: false, error: "Chunk hasil tidak valid" } };
      }
      await store.setKv(modderResultKey(job.id, index), chunkData, 3600);
      return { status: 200, body: { ok: true, received: index + 1, total } };
    }
    if (action === "result-finalize") {
      const total = Number(chunkTotal);
      if (!Number.isInteger(total) || total < 1 || total > 24) {
        return { status: 400, body: { ok: false, error: "Jumlah chunk tidak valid" } };
      }
      const parts = [];
      for (let i = 0; i < total; i++) {
        const raw = await store.getKv(modderResultKey(job.id, i));
        if (!raw) return { status: 400, body: { ok: false, error: `Chunk hasil ${i} hilang` } };
        parts.push(Buffer.from(raw, "base64"));
      }
      const buffer = Buffer.concat(parts);
      if (buffer.length > MODDER_MAX_RESULT_BYTES) {
        return { status: 400, body: { ok: false, error: "Hasil melewati batas kirim Telegram 48 MB" } };
      }
      const form = new FormData();
      form.append("chat_id", String(job.ownerId));
      form.append("caption", String(caption || `Hasil bedah ${job.fileName}`).slice(0, 1000));
      form.append("reply_markup", JSON.stringify(modderOptionsKeyboard(job.id)));
      form.append("document", new Blob([buffer]),
        String(fileName || "hasil-modder.zip").slice(0, 120));
      const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendDocument`, {
        method: "POST", body: form,
      });
      const data = await res.json().catch(() => ({}));
      for (let i = 0; i < total; i++) {
        await store.delKv(modderResultKey(job.id, i)).catch(() => {});
      }
      if (!data.ok) {
        return { status: 502, body: { ok: false, error: `Telegram sendDocument gagal: ${data.description || res.status}` } };
      }
      job.status = "laporan";
      job.lastReportAt = new Date().toISOString();
      await modderJobPut(job);
      return { status: 200, body: { ok: true, job: publicModderJob(job) } };
    }
    return { status: 400, body: { ok: false, error: "Aksi tidak dikenal" } };
  }

  async function handleMessage(message) {
    const chatId = message.chat.id;
    const userId = message.from?.id;
    const text = (message.text || "").trim();
    const isPrivate = message.chat.type === "private";

    // Forward dari channel oleh admin yang berisi file: langsung indeks,
    // jalan pintas bila postingan channel tidak sampai ke bot.
    const originChat = message.forward_origin?.chat;
    const fromStudioChannel = originChat?.type === "channel"
      && studioChannelId && String(originChat.id) === studioChannelId;
    if (fromStudioChannel && isPrivate && isAdmin(userId) && isApkFile(extractFile(message))) {
      await queueModderMessage(message);
      return;
    }
    if (fromStudioChannel && isPrivate && isAdmin(userId) && extractFile(message)) {
      const job = await queueStudioMessage(message);
      if (job) await sendText(chatId, studioJobText(job, "Rekaman Studio masuk antrean"));
      return;
    }
    if (originChat?.type === "channel" && isPrivate && isAdmin(userId) && extractFile(message)) {
      await indexMessage(message, { notifyChatId: chatId });
      return;
    }
    // Forward dari channel: bantu admin menemukan ID channel. Judul yang
    // mengandung kata Studio diarahkan ke STUDIO_CHANNEL_ID.
    if (originChat?.type === "channel" && isPrivate) {
      const isStudioTitle = /studio/i.test(originChat.title || "");
      await sendText(
        chatId,
        `<b>${isStudioTitle ? "Channel Studio" : "Channel gudang"}</b>\n├ ${escapeHtml(originChat.title || "")}\n├ ID: <code>${originChat.id}</code>\n└ isi ke ${isStudioTitle ? "STUDIO_CHANNEL_ID" : "STORAGE_CHANNEL_ID"} di Vercel`,
      );
      return;
    }

    // APK dari admin di chat pribadi masuk Mode Modder, bukan gudang.
    if (isPrivate && isAdmin(userId) && isApkFile(extractFile(message))) {
      await queueModderMessage(message);
      return;
    }
    // File yang dikirim langsung ke bot. Admin mengindeks gudang;
    // klien beta mengirim rekaman Studio dengan caption format.
    if (extractFile(message)) {
      if (isPrivate && !(await asAdminView(userId))) {
        await queueClientMessage(message);
      } else if (isAdmin(userId)) {
        await indexMessage(message, { notifyChatId: chatId });
      }
      return;
    }

    if (!text) return;
    // Detail tugas Modder: teks bebas pertama sesudah tombol opsi yang
    // butuh detail (string/class/banding) jadi detail job, bukan AI.
    if (isPrivate && !text.startsWith("/") && userId && isAdmin(userId)) {
      const waiting = (await modderJobsAll().catch(() => []))
        .find((j) => String(j.ownerId) === String(userId)
          && (j.status === "menunggu-detail"
            || (["antrean", "dibedah"].includes(j.status)
              && ["string", "class"].includes(j.task) && !j.detail)));
      if (waiting) {
        waiting.detail = text.slice(0, 500);
        if (waiting.status === "menunggu-detail") waiting.status = "antrean";
        await modderJobPut(waiting);
        await sendText(chatId, modderJobText(waiting, "Tugas Modder masuk antrean"));
        return;
      }
    }
    // Catatan revisi klien: teks bebas pertama sesudah tombol Revisi
    // disimpan sebagai catatan job, bukan dilempar ke chat AI.
    if (isPrivate && !text.startsWith("/") && userId) {
      const waiting = (await store.allJobs().catch(() => []))
        .find((j) => String(j.ownerId) === String(userId)
          && j.status === "revisi" && !j.revisionNote);
      if (waiting) {
        waiting.revisionNote = text.slice(0, 500);
        waiting.updatedAt = new Date().toISOString();
        await store.putJob(waiting);
        await sendText(chatId, [
          "<b>Catatan revisi diterima</b>",
          `├ ${escapeHtml(waiting.resultTitle || waiting.title)}`,
          "└ Preview berikutnya dikirim ke chat ini",
        ].join("\n"));
        await notifyAdmins(studioJobText(waiting, "Catatan revisi klien")).catch(() => {});
        return;
      }
    }
    // Persetujuan topup Vplaystore dari admin: "oke acc", "setujui",
    // "tolak" mengutip notifikasi topup atau menyebut kode ordernya.
    // Ditangani di sini supaya tidak jatuh ke chat AI.
    if (isPrivate && isAdmin(userId) && !text.startsWith("/")) {
      const quoted = message.reply_to_message?.text || "";
      const codeMatch = (text + " " + quoted).toUpperCase().match(/VP-[A-Z0-9]{6}/);
      const lower = text.toLowerCase();
      const approve = /\b(acc|setuju|approve|oke|ok|gas|lanjut)\b/.test(lower);
      const reject = /\b(tolak|reject|batal|jangan)\b/.test(lower);
      if (codeMatch && (approve || reject) && /topup|vplaystore/i.test(quoted + " " + text)) {
        const order = await decideVplayTopup(codeMatch[0], approve && !reject);
        if (order) {
          await sendText(chatId, vplayDecisionText(order));
          return;
        }
      }
    }
    if (rateLimited(userId)) {
      await sendText(chatId, "Terlalu cepat. Tunggu sebentar ya.");
      return;
    }

    const [rawCommand, ...rest] = text.split(/\s+/);
    const command = rawCommand.toLowerCase().replace(/@\w+$/, "");
    const arg = rest.join(" ").trim();

    switch (command) {
      case "/start": {
        if (arg.startsWith("dl_")) {
          const file = await store.getFile(arg.slice(3));
          if (file) { await deliverFile(chatId, file); return; }
          await sendText(chatId, "File dari tautan itu sudah tidak ada di gudang.");
          return;
        }
        await ensureUser(userId,
          [message.from?.first_name, message.from?.last_name].filter(Boolean).join(" "));
        await sendStart(chatId);
        return;
      }
      case "/help":
        await sendText(chatId, helpText);
        return;
      case "/downloader": {
        if (!isPrivate) {
          await sendText(chatId, "Downloader dibuka dari chat pribadi bot ini ya, kirim /downloader di sana.");
          return;
        }
        await sendText(chatId, [
          "<b>Aiverse Downloader</b>",
          "├ YouTube dan TikTok, beta khusus admin",
          "├ Tempel link, pilih kualitas, hasil masuk chat ini",
          "└ Instagram belum didukung",
        ].join("\n"), {
          reply_markup: { inline_keyboard: [[{ text: "Buka Downloader", web_app: { url: miniAppUrl } }]] },
        });
        return;
      }
      case "/modder": {
        if (!isAdmin(userId)) { await sendText(chatId, "Mode Modder beta khusus admin."); return; }
        const jobs = await modderJobsAll();
        const active = jobs.filter((j) => MODDER_ACTIVE.includes(j.status) || j.status === "laporan");
        const lines = [
          "<b>Aiverse Mode Modder</b>",
          "├ Kirim APK/APKM sebagai dokumen (chat bot maks 20 MB)",
          "├ File lebih besar: upload ke channel Studio Storage",
          "├ Caption boleh berisi pertanyaan bedahnya",
          "├ Muse membongkar dengan REA, hasil balik ke chat ini",
          "└ Sesudah laporan, pilih lanjutan lewat tombolnya",
        ];
        if (active.length) {
          lines.push("", "<b>Job Modder terakhir</b>");
          for (const j of active.slice(-5)) {
            lines.push(`├ ${escapeHtml(j.fileName)} · ${escapeHtml(j.status)} · <code>${escapeHtml(j.id)}</code>`);
          }
          lines[lines.length - 1] = lines[lines.length - 1].replace(/^├/, "└");
        }
        await sendText(chatId, lines.join("\n"));
        return;
      }
      case "/katalog":
      case "/catalog": {
        if (!isPrivate) {
          await sendText(chatId, "Katalog dibuka dari chat pribadi bot ini ya, kirim /katalog di sana.");
          return;
        }
        await sendText(
          chatId,
          "<b>Katalog Aiverse</b>\n└ jelajahi gudang, ketuk file untuk dikirim ke chat ini",
          { reply_markup: { inline_keyboard: [[catalogButton()]] } },
        );
        return;
      }
      case "/cari":
      case "/search":
        if (!arg) { await sendText(chatId, "Contoh: /cari avengers endgame"); return; }
        await doSearch(chatId, arg);
        return;
      case "/list":
      case "/terbaru":
        await doList(chatId);
        return;
      case "/myid":
        await sendText(chatId, `<b>ID Telegram</b>\n${isAdmin(userId) ? `├ <code>${userId}</code>\n└ admin Aiverse` : `└ <code>${userId}</code>`}`);
        return;
      case "/lupa":
        await store.delKv(HIST_PREFIX + userId).catch(() => {});
        await sendText(chatId, "Ingatan percakapan AI sudah dihapus.");
        return;
      case "/ai":
        if (!arg) { await sendText(chatId, "Contoh: /ai jelaskan lubang hitam dengan sederhana"); return; }
        await doAi(chatId, userId, arg);
        return;
      case "/studio": {
        await doStudioMenu(chatId, userId);
        return;
      }
      case "/antrean": {
        await doStudioQueue(chatId, userId);
        return;
      }
      case "/hasil": {
        await doStudioResult(chatId, userId);
        return;
      }
      case "/saldo":
        await doSaldo(chatId, userId);
        return;
      case "/riwayat":
        await doRiwayat(chatId, userId);
        return;
      case "/kode":
        await doKode(chatId, userId);
        return;
      case "/trial": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const me = await ensureUser(userId);
        me.beta = true;
        me.clientMode = true;
        let granted = 0;
        if (!me.trialUsed) {
          me.trialUsed = true;
          granted = 1000000;
        }
        await store.putUser(me);
        if (granted) {
          await store.incrNumber(balanceKey(userId), granted);
          await ledger(userId, "trial", granted, "Token trial beta");
        }
        const balance = await store.getNumber(balanceKey(userId));
        await sendText(chatId, [
          "<b>Trial klien aktif</b>",
          granted ? "├ Token trial +1.000.000 masuk" : "├ Token trial sudah pernah dipakai",
          `├ Saldo: ${fmtToken(balance)} token`,
          "├ Mode klien menyala: /studio, upload rekaman, dan preview persis seperti klien beta",
          "└ Matikan dengan /modeklien off",
        ].join("\n"));
        return;
      }
      case "/modeklien": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const me = await ensureUser(userId);
        me.clientMode = arg !== "off";
        if (me.clientMode) me.beta = true;
        await store.putUser(me);
        await sendText(chatId, `<b>Mode klien ${me.clientMode ? "menyala" : "mati"}</b>\n└ ${me.clientMode ? "Kamu tampil sebagai klien beta di Studio." : "Kembali ke tampilan admin."}`);
        return;
      }
      case "/beta": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const [targetId, mode] = arg.split(/\s+/);
        if (!/^\d+$/.test(targetId || "")) {
          await sendText(chatId, "Contoh: /beta &lt;ID Telegram&gt; untuk memberi akses, /beta &lt;ID&gt; off untuk mencabut.");
          return;
        }
        const target = await ensureUser(targetId);
        target.beta = mode !== "off";
        await store.putUser(target);
        await sendText(chatId, `<b>Beta Studio</b>\n├ ID <code>${targetId}</code>\n└ akses beta ${target.beta ? "diberikan" : "dicabut"}`);
        if (target.beta) {
          await sendText(targetId, "<b>Akses beta Aiverse Studio dibuka</b>\n└ Ketik /studio untuk mulai, token trial diberikan admin.").catch(() => {});
        }
        return;
      }
      case "/topup": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const [targetId, amountRaw] = arg.split(/\s+/);
        const amount = Number(String(amountRaw || "").replace(/[^0-9]/g, ""));
        if (!/^\d+$/.test(targetId || "") || !amount) {
          await sendText(chatId, "Contoh: /topup &lt;ID Telegram&gt; 1000000");
          return;
        }
        await ensureUser(targetId);
        const balance = await store.incrNumber(balanceKey(targetId), amount);
        await ledger(targetId, "topup", amount, "Topup token dari admin");
        await sendText(chatId, `<b>Topup token</b>\n├ ID <code>${targetId}</code> +${fmtToken(amount)}\n└ Saldo sekarang ${fmtToken(balance)} token`);
        await sendText(targetId, [
          "<b>Saldo token masuk</b>",
          `├ +${fmtToken(amount)} token`,
          `└ Saldo sekarang ${fmtToken(balance)} token`,
        ].join("\n")).catch(() => {});
        return;
      }
      case "/ban":
      case "/unban": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        if (!/^\d+$/.test(arg)) { await sendText(chatId, `Contoh: ${command} &lt;ID Telegram&gt;`); return; }
        const target = await ensureUser(arg);
        target.banned = command === "/ban";
        await store.putUser(target);
        await sendText(chatId, `<b>${target.banned ? "Ban" : "Unban"} klien</b>\n└ ID <code>${arg}</code>`);
        return;
      }
      case "/klien": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const users = (await store.allUsers()).slice(0, 20);
        if (!users.length) { await sendText(chatId, "<b>Klien Aiverse</b>\n└ belum ada akun klien."); return; }
        const lines = ["<b>Klien Aiverse</b>"];
        for (const u of users) {
          const balance = await store.getNumber(balanceKey(u.id));
          lines.push(`├ <code>${u.id}</code>${u.name ? ` ${escapeHtml(u.name)}` : ""} · ${fmtToken(balance)} token${u.beta ? " · beta" : ""}${u.banned ? " · banned" : ""}`);
        }
        lines[lines.length - 1] = lines[lines.length - 1].replace(/^├/, "└");
        await sendText(chatId, lines.join("\n"));
        return;
      }
      case "/index": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const target = message.reply_to_message;
        if (!target || !extractFile(target)) {
          await sendText(chatId, "Balas pesan file-nya dengan /index, atau kirim file-nya langsung ke bot ini.");
          return;
        }
        await indexMessage(target, { notifyChatId: chatId });
        return;
      }
      case "/hapus": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        if (!arg) { await sendText(chatId, "Contoh: /hapus &lt;ID file&gt; atau /hapus &lt;judul&gt;"); return; }
        let file = await store.getFile(arg);
        if (!file) file = searchFiles(await store.allFiles(), arg)[0] || null;
        if (!file) { await sendText(chatId, "File tidak ketemu di index."); return; }
        await store.deleteFile(file.id);
        await sendText(chatId, `<b>Dihapus dari index</b>\n├ ${escapeHtml(displayTitle(file))}${badge(file)}\n└ file gudang tetap ada`);
        return;
      }
      case "/status":
      case "/stats": {
        if (!isAdmin(userId)) { await sendText(chatId, "Perintah ini khusus admin."); return; }
        const files = await store.allFiles();
        const totalSize = files.reduce((sum, f) => sum + (f.size || 0), 0);
        const jobs = await store.allJobs();
        const activeJobs = jobs.filter(isActiveStudioJob).length;
        await sendText(
          chatId,
          [
            `<b>Status Aiverse v${VERSION}</b>`,
            `├ File: ${files.length} • ${formatSize(totalSize)}`,
            `├ Index: ${store.persistent ? "Upstash • persisten" : "TIDAK persisten"}`,
            `├ Channel: ${storageChannelId ? `terkunci •••${storageChannelId.slice(-4)}` : "belum dikunci"}`,
            `├ Admin: ${adminIds.size} akun`,
            `├ AI: ${env.AI_MODEL || (env.OPENROUTER_API_KEY ? "openrouter/free" : "kilo-auto/free")}`,
            `└ Studio: ${studioChannelId ? `terkunci •••${studioChannelId.slice(-4)}` : "belum dikunci"} • antrean aktif ${activeJobs}`,
          ].join("\n"),
        );
        return;
      }
      default:
        break;
    }

    if (command.startsWith("/")) {
      await sendText(chatId, "Perintah tidak dikenal. Ketik /help untuk daftar perintah.");
      return;
    }

    const scheduleIntent = parseScheduleIntent(text);
    if (scheduleIntent) {
      await doScheduleCommand(chatId, userId, scheduleIntent);
      return;
    }
    const intent = parseSearchIntent(text);
    if (intent) {
      await doSearch(chatId, intent);
      return;
    }
    await doAi(chatId, userId, text);
  }

  async function handleCallback(callback) {
    const chatId = callback.message?.chat?.id;
    const data = callback.data || "";
    await tg("answerCallbackQuery", { callback_query_id: callback.id }).catch(() => {});
    if (!chatId) return;
    if (data === "menu:list") { await doList(chatId); return; }
    if (data === "menu:help") { await sendText(chatId, helpText); return; }
    if (data.startsWith("studio:")) {
      const fromId = callback.from?.id;
      if (data === "studio:antrean") { await doStudioQueue(chatId, fromId); return; }
      if (data === "studio:hasil") { await doStudioResult(chatId, fromId); return; }
      if (data === "studio:cara") { await doStudioHow(chatId, fromId); return; }
      const decision = data.match(/^studio:(setujui|revisi):(.+)$/);
      if (decision) {
        const [, action, jobId] = decision;
        const job = await store.getJob(jobId).catch(() => null);
        if (!job) {
          await sendText(chatId, `<b>Studio</b>\n└ job <code>${escapeHtml(jobId)}</code> tidak ketemu di antrean.`);
          return;
        }
        // Keputusan preview hanya pemilik job; job admin (tanpa owner)
        // hanya admin. Admin boleh memutuskan job klien sebagai override.
        const isOwner = job.ownerId
          ? String(job.ownerId) === String(fromId)
          : isAdmin(fromId);
        if (!isOwner && !isAdmin(fromId)) {
          await sendText(chatId, "Preview ini bukan milikmu.");
          return;
        }
        if (job.status !== "preview") {
          await sendText(chatId, `<b>Studio</b>\n└ job ini sudah berstatus ${studioStatusLabel(job.status)}.`);
          return;
        }
        job.updatedAt = new Date().toISOString();
        if (action === "setujui" && job.ownerId) {
          const charge = await settleCharge(job);
          job.status = "selesai";
          await store.putJob(job);
          const balance = await store.getNumber(balanceKey(job.ownerId));
          await sendText(chatId, [
            "<b>Selesai</b>",
            `├ ${escapeHtml(job.resultTitle || job.title)}`,
            `├ Token terpakai ${fmtToken(charge)} · sisa saldo ${fmtToken(balance)} token`,
            "└ File final di atas siap diupload ke channel kamu sendiri",
          ].join("\n"));
          await notifyAdmins(studioJobText(job, "Job klien selesai")).catch(() => {});
        } else if (action === "setujui") {
          job.status = "disetujui";
          await store.putJob(job);
          await sendText(chatId, [
            "<b>Preview Studio disetujui</b>",
            `├ ${escapeHtml(job.resultTitle || job.title)}`,
            `├ ID: <code>${escapeHtml(job.id)}</code>`,
            "└ hasil di-hold, penjadwalan platform menunggu perintah Alfi",
          ].join("\n"));
        } else {
          job.status = "revisi";
          job.revisionCount = (job.revisionCount || 0) + 1;
          job.revisionNote = null;
          await store.putJob(job);
          await sendText(chatId, [
            "<b>Preview Studio minta revisi</b>",
            `├ ${escapeHtml(job.resultTitle || job.title)}`,
            `├ ID: <code>${escapeHtml(job.id)}</code>`,
            "└ kirim catatan revisinya ya, bagian mana yang harus diubah",
          ].join("\n"));
          if (job.ownerId) {
            await notifyAdmins(studioJobText(job, "Klien minta revisi")).catch(() => {});
          }
        }
        return;
      }
      return;
    }
    if (data.startsWith("vplay:")) {
      const [, action, code] = data.split(":");
      if (!isAdmin(callback.from?.id)) {
        await sendText(chatId, "Keputusan topup khusus admin.");
        return;
      }
      const order = await decideVplayTopup(code, action === "acc");
      await sendText(chatId, order ? vplayDecisionText(order)
        : "Order topup itu tidak ditemukan di server.");
      return;
    }
    if (data.startsWith("modder:")) {
      const fromId = callback.from?.id;
      const [, optionId, jobId] = data.split(":");
      const option = modderOption(optionId);
      const job = await modderJobGet(jobId).catch(() => null);
      if (!option || !job) {
        await sendText(chatId, "<b>Mode Modder</b>\n└ job tidak ketemu, kirim APK-nya lagi ya.");
        return;
      }
      if (!isAdmin(fromId) || String(job.ownerId) !== String(fromId)) {
        await sendText(chatId, "Job Modder ini bukan milikmu.");
        return;
      }
      if (optionId === "selesai") {
        job.status = "selesai";
        job.task = "selesai";
        job.taskLabel = option.task;
        await modderJobPut(job);
        await sendText(chatId, modderJobText(job, "Job Modder selesai")
          + "\n\nFile kerja di VM dibersihkan Muse. Kirim APK lain kapan saja.");
        return;
      }
      job.task = optionId;
      job.taskLabel = option.task;
      job.detail = null;
      if (option.needsDetail) {
        job.status = "menunggu-detail";
        await modderJobPut(job);
        await sendText(chatId, [
          `<b>${escapeHtml(option.label)}</b>`,
          `├ ${escapeHtml(job.fileName)}`,
          "└ Kirim detailnya sebagai pesan berikutnya, mis. nama class, kata yang dicari, atau versi pembandingnya",
        ].join("\n"));
      } else {
        job.status = "antrean";
        await modderJobPut(job);
        await sendText(chatId, modderJobText(job, "Tugas Modder masuk antrean")
          + (option.detailHint
            ? `\n\nWorker mulai bedah umum. Ada target khusus (${option.detailHint})? Kirim sebagai pesan berikutnya.`
            : ""));
      }
      return;
    }
    if (data.startsWith("dl:")) {
      const file = await store.getFile(data.slice(3));
      if (!file) {
        await sendText(chatId, "File itu sudah tidak ada di index gudang.");
        return;
      }
      await deliverFile(chatId, file);
    }
  }

  // Trigger topup Vplaystore: APK mengirim order saat pembeli menekan
  // "Saya Sudah Bayar", server menyimpan order dan memberi tahu admin
  // lewat Telegram. Saldo tetap dikreditkan manual sesudah mutasi
  // AfiStore terverifikasi; endpoint ini hanya pemicu + catatan order.
  async function handleVplayTopup(body = {}, ip = "") {
    const amount = Number(body.amount);
    const code = String(body.code || "").trim().toUpperCase();
    if (!VPLAY_TOPUP_AMOUNTS.includes(amount)) {
      return { status: 400, body: { ok: false, error: "Nominal topup tidak dikenal" } };
    }
    if (!/^VP-[A-Z0-9]{6}$/.test(code)) {
      return { status: 400, body: { ok: false, error: "Kode order tidak valid" } };
    }
    const existing = await store.hashGet(VPLAY_TOPUPS_KEY, code).catch(() => null);
    if (existing) {
      return { status: 200, body: { ok: true, duplicate: true, code } };
    }
    // Batas kasar anti-spam per IP per jam; order sah jauh di bawah ini.
    if (ip) {
      const bucket = Math.floor(Date.now() / 3600000);
      const hits = await store.incrNumber(`vplaystore:rate:${ip}:${bucket}`, 1).catch(() => 0);
      if (hits > 10) {
        return { status: 429, body: { ok: false, error: "Terlalu banyak order, coba lagi nanti" } };
      }
    }
    const promo = body.promo === true;
    const bonus = promo ? Math.round(amount * 0.25) : 0;
    const order = {
      code, amount, bonus, total: amount + bonus, promo,
      status: "menunggu-verifikasi",
      at: new Date().toISOString(),
    };
    await store.hashPut(VPLAY_TOPUPS_KEY, code, JSON.stringify(order));
    const rp = (n) => "Rp" + Number(n).toLocaleString("id-ID");
    const delivered = await notifyAdmins([
      "<b>Topup Vplaystore masuk</b>",
      `├ Kode: <code>${escapeHtml(code)}</code>`,
      `├ Bayar: ${rp(amount)} via QRIS AfiStore`,
      bonus ? `├ Bonus promo 25%: ${rp(bonus)}` : "├ Tanpa bonus promo",
      `├ Saldo masuk: ${rp(order.total)}`,
      "└ Cek mutasi AfiStore, cocokkan nominal + kode di catatan, lalu ketuk Setujui",
    ].join("\n"), {
      reply_markup: { inline_keyboard: [[
        { text: "Setujui", callback_data: `vplay:acc:${code}` },
        { text: "Tolak", callback_data: `vplay:rej:${code}` },
      ]] },
    }).catch(() => 0);
    return { status: 200, body: { ok: true, code, amount, bonus, total: order.total, notified: delivered } };
  }

  async function vplayTopupGet(code) {
    const raw = await store.hashGet(VPLAY_TOPUPS_KEY, String(code || "").toUpperCase()).catch(() => null);
    try { return raw ? JSON.parse(raw) : null; } catch { return null; }
  }

  // Status order untuk aplikasi Vplaystore mengecek hasil verifikasi.
  async function handleVplayTopupStatus(code) {
    const order = await vplayTopupGet(code);
    if (!order) return { status: 404, body: { ok: false, error: "Order tidak ditemukan" } };
    return { status: 200, body: { ok: true, code: order.code, status: order.status,
      amount: order.amount, bonus: order.bonus, total: order.total } };
  }

  // Keputusan admin atas order topup: tombol Setujui/Tolak di notifikasi
  // atau balasan teks "oke acc" mengutip notifikasinya. Tanpa ini teks
  // persetujuan admin jatuh ke chat AI yang tidak paham konteksnya.
  async function decideVplayTopup(code, approve) {
    const order = await vplayTopupGet(code);
    if (!order) return null;
    if (order.status !== "menunggu-verifikasi") return order;
    order.status = approve ? "disetujui" : "ditolak";
    order.decidedAt = new Date().toISOString();
    await store.hashPut(VPLAY_TOPUPS_KEY, order.code, JSON.stringify(order));
    return order;
  }

  function vplayDecisionText(order) {
    const rp = (n) => "Rp" + Number(n).toLocaleString("id-ID");
    if (order.status === "disetujui") {
      return ["<b>Topup Vplaystore disetujui</b>",
        `├ Kode: <code>${escapeHtml(order.code)}</code>`,
        `├ Saldo masuk: ${rp(order.total)}`,
        "└ Pembeli membuka Vplaystore, saldonya bertambah otomatis"].join("\n");
    }
    return ["<b>Topup Vplaystore ditolak</b>",
      `├ Kode: <code>${escapeHtml(order.code)}</code>`,
      "└ Pembeli melihat status ditolak di riwayat topupnya"].join("\n");
  }

  async function handleChannelPost(message) {
    const chatId = String(message.chat.id);
    // Rekaman Studio masuk antrean produksi, bukan katalog file.
    // Pengecualian: APK di channel Studio adalah Mode Modder.
    if (studioChannelId && chatId === studioChannelId) {
      const file = extractFile(message);
      if (isApkFile(file)) {
        const ownerId = String([...adminIds][0] || "");
        await queueModderFile(file, message.caption || "", ownerId, ownerId, true);
        return;
      }
      await queueStudioMessage(message);
      return;
    }
    if (storageChannelId && chatId !== storageChannelId) return;
    await indexMessage(message);
  }

  async function handleUpdate(update) {
    if (update.update_id != null) {
      const claimed = await store.claimUpdate(update.update_id).catch(() => true);
      if (!claimed) return;
    }
    if (update.message) await handleMessage(update.message);
    else if (update.callback_query) await handleCallback(update.callback_query);
    else if (update.channel_post) await handleChannelPost(update.channel_post);
    else if (update.edited_channel_post) await handleChannelPost(update.edited_channel_post);
  }

  return {
    handleUpdate, handleCatalog, handleDownload, handleDownloadWorker, handleStudioApi, handleStudioSignal, handleModderWorker, handleModderSignal, handleVplayTopup, handleVplayTopupStatus, serveThumb, serveAvatar,
    store, isAdmin, miniAppUrl, version: VERSION,
  };
}
