import { createBot, VERSION } from "../lib/aiverse.js";
import { MINIAPP_HTML } from "../lib/miniapp-page.js";

const bot = createBot();

// Function ringan digabung di sini lewat rewrite vercel.json:
// /api/app, /api/avatar, /api/thumb, /api/studio-signal,
// /api/modder-signal, /api/vplay-topup. Paket Hobby Vercel membatasi
// 12 Serverless Function per deployment; penggabungan ini (bersama
// api/worker.js dan api/miniapp.js) menyisakan 4 function aktif:
// index, webhook, worker, miniapp. URL publik tidak berubah.
async function jsonRoute(res, label, run) {
  try {
    const { status, body } = await run();
    res.status(status).json(body);
  } catch (err) {
    console.error(`Aiverse ${label} error:`, err);
    res.status(500).json({ ok: false, error: `${label} lagi bermasalah, coba lagi` });
  }
}

async function handleVplayTopupRoute(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method === "GET") {
    // Cek status order: aplikasi menanyakan hasil verifikasi admin.
    await jsonRoute(res, "Status topup", () => bot.handleVplayTopupStatus(req.query?.code));
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  await jsonRoute(res, "Trigger topup", () => bot.handleVplayTopup(body, ip));
}

export default async function handler(req, res) {
  const route = String(req.query?.route || "");
  if (route === "app") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(MINIAPP_HTML);
    return;
  }
  if (route === "avatar") {
    try {
      const avatar = await bot.serveAvatar();
      if (!avatar) {
        res.status(404).json({ ok: false, error: "Foto profil bot belum tersedia" });
        return;
      }
      res.setHeader("Content-Type", avatar.contentType);
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
      res.status(200).send(avatar.buffer);
    } catch (err) {
      console.error("Aiverse avatar error:", err);
      res.status(502).json({ ok: false, error: "Foto profil gagal diambil" });
    }
    return;
  }
  if (route === "thumb") {
    try {
      const thumb = await bot.serveThumb(req.query || {});
      if (!thumb) {
        res.status(404).json({ ok: false, error: "Poster tidak ada atau tautan kedaluwarsa" });
        return;
      }
      res.setHeader("Content-Type", thumb.contentType);
      res.setHeader("Cache-Control", "private, max-age=3000");
      res.status(200).send(thumb.buffer);
    } catch (err) {
      console.error("Aiverse thumb error:", err);
      res.status(502).json({ ok: false, error: "Poster gagal diambil" });
    }
    return;
  }
  if (route === "studio-signal" || route === "modder-signal") {
    if (req.method !== "GET") {
      res.status(405).json({ ok: false, error: "Pakai GET" });
      return;
    }
    const label = route === "studio-signal" ? "Sinyal Studio" : "Sinyal Modder";
    await jsonRoute(res, label, () =>
      route === "studio-signal" ? bot.handleStudioSignal() : bot.handleModderSignal());
    return;
  }
  if (route === "vplay-topup") {
    await handleVplayTopupRoute(req, res);
    return;
  }
  res.status(200).json({
    ok: true,
    service: "Aiverse — Assistant Intelligent Multiverse",
    version: VERSION,
    webhook: "/api/webhook",
    miniapp: "/api/app",
    studio: "/api/studio",
    studioSignal: "/api/studio-signal",
    vplayTopup: "/api/vplay-topup",
  });
}
