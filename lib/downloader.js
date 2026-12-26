// Downloader Aiverse v0.5.1 — helper murni untuk link YouTube/TikTok.
// Mesin unduhnya yt-dlp di worker VM Muse; file ini hanya memvalidasi
// URL, menormalkan hasil probe yt-dlp, dan menentukan format unduhan.
// Instagram sengaja belum didukung: spike 27 Des 2026 timeout dari VM.

export const DL_MAX_DURATION_SEC = 60 * 60;
export const DL_MAX_BYTES = 48 * 1024 * 1024;
export const DL_QUEUE_MAX = 10;

const YT_HOSTS = new Set([
  "youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com",
  "youtu.be", "www.youtu.be",
]);
const TT_HOSTS = new Set([
  "tiktok.com", "www.tiktok.com", "m.tiktok.com",
  "vm.tiktok.com", "vt.tiktok.com",
]);

// Kenali link YouTube/TikTok dan kembalikan bentuk kanonisnya.
// Mengembalikan null untuk domain lain (allowlist, anti SSRF/abuse).
export function parseMediaUrl(raw) {
  let url;
  try { url = new URL(String(raw || "").trim()); } catch { return null; }
  if (!["http:", "https:"].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase();
  if (YT_HOSTS.has(host)) {
    let id = "";
    if (host.endsWith("youtu.be")) {
      id = url.pathname.split("/").filter(Boolean)[0] || "";
    } else if (url.pathname === "/watch") {
      id = url.searchParams.get("v") || "";
    } else {
      const m = url.pathname.match(/^\/(shorts|live|embed|v)\/([\w-]{6,})/);
      if (m) id = m[2];
    }
    if (!/^[\w-]{6,20}$/.test(id)) return null;
    return {
      platform: "youtube",
      videoId: id,
      url: `https://www.youtube.com/watch?v=${id}`,
    };
  }
  if (TT_HOSTS.has(host)) {
    const m = url.pathname.match(/\/video\/(\d{6,})/);
    if (m) {
      const user = (url.pathname.match(/^\/(@[\w.]+)\//) || [])[1] || "";
      return {
        platform: "tiktok",
        videoId: m[1],
        url: user
          ? `https://www.tiktok.com/${user}/video/${m[1]}`
          : `https://www.tiktok.com/video/${m[1]}`,
      };
    }
    // Link pendek vm/vt.tiktok.com: ID asli baru diketahui sesudah probe.
    if (host.startsWith("vm.") || host.startsWith("vt.")) {
      const code = url.pathname.split("/").filter(Boolean)[0] || "";
      if (!/^[\w-]{4,}$/.test(code)) return null;
      return { platform: "tiktok", videoId: null, url: `https://${host}/${code}/` };
    }
    return null;
  }
  return null;
}

export const DL_PLATFORM_LABEL = { youtube: "YouTube", tiktok: "TikTok" };

// Pilihan format yang ditawarkan ke pengguna. Worker menerjemahkannya
// menjadi argumen yt-dlp; server tidak pernah menerima format bebas.
export const DL_FORMATS = {
  video: [
    { id: "1080p", label: "MP4 1080p", desc: "Full HD • gambar + suara", maxRes: 1080 },
    { id: "720p", label: "MP4 720p", desc: "HD • seimbang untuk HP", maxRes: 720 },
    { id: "480p", label: "MP4 480p", desc: "Hemat kuota dan penyimpanan", maxRes: 480 },
    { id: "360p", label: "MP4 360p", desc: "Paling ringan", maxRes: 360 },
  ],
  audio: [
    { id: "mp3", label: "MP3", desc: "Audio hasil konversi", maxRes: null },
    { id: "m4a", label: "M4A", desc: "Audio asli • siap paling cepat", maxRes: null },
  ],
};

export function findDlFormat(mode, formatId) {
  return (DL_FORMATS[mode] || []).find((f) => f.id === formatId) || null;
}

// Resolusi efektif format yt-dlp: sisi pendek untuk video vertikal,
// tinggi untuk horizontal. 720x1280 terhitung 720p.
function effectiveRes(f) {
  const w = Number(f.width) || 0;
  const h = Number(f.height) || 0;
  if (!w && !h) return 0;
  if (!w) return h;
  if (!h) return w;
  return Math.min(w, h);
}

function sizeOf(f) {
  return Number(f.filesize || f.filesize_approx || 0) || null;
}

// Normalkan JSON probe yt-dlp (-J) menjadi info + daftar format yang
// aman ditampilkan Mini App. Ukuran video = video terbaik <= batas
// resolusi (utamakan H.264 supaya Telegram bisa memutar) + audio terbaik.
export function normalizeProbe(info, platform) {
  if (!info || typeof info !== "object") return null;
  const formats = Array.isArray(info.formats) ? info.formats : [];
  const videos = formats.filter((f) =>
    f.vcodec && f.vcodec !== "none" && effectiveRes(f) > 0
    && !String(f.format_note || "").toLowerCase().includes("watermark"));
  const audios = formats.filter((f) =>
    f.acodec && f.acodec !== "none" && (!f.vcodec || f.vcodec === "none"));
  const bestAudioSize = audios.reduce((m, f) => Math.max(m, sizeOf(f) || 0), 0) || null;

  const videoChoices = DL_FORMATS.video.map((choice) => {
    const pool = videos.filter((f) => effectiveRes(f) <= choice.maxRes);
    if (!pool.length) return { ...choice, available: false, size: null };
    const h264 = pool.filter((f) => String(f.vcodec).startsWith("avc"));
    const pickFrom = h264.length ? h264 : pool;
    const best = pickFrom.reduce((a, b) =>
      (effectiveRes(b) > effectiveRes(a)
        || (effectiveRes(b) === effectiveRes(a) && (sizeOf(b) || 0) > (sizeOf(a) || 0))) ? b : a);
    const hasAudio = best.acodec && best.acodec !== "none";
    const size = sizeOf(best)
      ? sizeOf(best) + (hasAudio ? 0 : (bestAudioSize || 0))
      : null;
    return {
      ...choice,
      available: true,
      size,
      res: effectiveRes(best),
      width: best.width || null,
      height: best.height || null,
      tooBig: Boolean(size && size > DL_MAX_BYTES),
    };
  }).filter((c, i, arr) =>
    // Sembunyikan pilihan yang resolusi aslinya sama dengan pilihan
    // lebih kecil berikutnya (mis. TikTok hanya 540p: 1080/720/540
    // tampil satu saja sebagai kualitas terbaik yang ada).
    c.available && !arr.some((o, j) => j > i && o.available && o.res === c.res));

  const duration = Number(info.duration) || null;
  const audioChoices = DL_FORMATS.audio.map((choice) => {
    let size = bestAudioSize;
    if (choice.id === "mp3" && duration) {
      // Perkiraan MP3 hasil konversi 128 kbps (sama dengan worker).
      size = Math.round(duration * 128 * 1000 / 8);
    }
    return { ...choice, available: audios.length > 0 || platform === "tiktok", size };
  });

  const thumbs = Array.isArray(info.thumbnails) ? info.thumbnails : [];
  const thumb = info.thumbnail
    || thumbs.filter((t) => t.url).sort((a, b) =>
      ((b.width || 0) * (b.height || 0)) - ((a.width || 0) * (a.height || 0)))[0]?.url
    || null;

  return {
    platform,
    videoId: String(info.id || "") || null,
    title: String(info.title || "Tanpa judul").slice(0, 200),
    uploader: String(info.uploader || info.channel || "").slice(0, 80) || null,
    duration,
    thumbnail: thumb,
    webpageUrl: String(info.webpage_url || "") || null,
    formats: { video: videoChoices, audio: audioChoices },
  };
}

export function dlCacheKey(platform, videoId, mode, formatId) {
  return `${platform}:${videoId}:${mode}:${formatId}`;
}

// Bentuk aman job untuk Mini App: tanpa URL mentah pengguna lain,
// tanpa fileId, tanpa secret apa pun.
export function publicDlJob(job) {
  if (!job) return null;
  return {
    id: job.id,
    kind: job.kind,
    platform: job.platform,
    status: job.status,
    progress: job.progress || 0,
    step: job.step || null,
    error: job.error || null,
    mode: job.mode || null,
    formatId: job.formatId || null,
    formatLabel: job.formatLabel || null,
    resultSize: job.resultSize || null,
    probe: job.probe || null,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt || job.createdAt,
  };
}
