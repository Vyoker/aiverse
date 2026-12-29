import { createBot, VERSION } from "../lib/aiverse.js";

const bot = createBot();

// Trigger topup Vplaystore digabung ke function ini lewat rewrite
// /api/vplay-topup (lihat vercel.json): paket Hobby Vercel membatasi
// 12 Serverless Function per deployment dan Aiverse sudah memakai 12,
// jadi file api/vplay-topup.js terpisah membuat deploy gagal.
async function handleVplayTopupRoute(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    let body = req.body || {};
    if (typeof body === "string") {
      try { body = JSON.parse(body); } catch { body = {}; }
    }
    const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    const { status, body: out } = await bot.handleVplayTopup(body, ip);
    res.status(status).json(out);
  } catch (err) {
    console.error("Aiverse vplay-topup error:", err);
    res.status(500).json({ ok: false, error: "Trigger topup lagi bermasalah, coba lagi" });
  }
}

export default async function handler(req, res) {
  const route = String(req.query?.route || "");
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
