import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// Trigger topup Vplaystore: APK (WebView asal file://) mengirim order
// saat pembeli menekan "Saya Sudah Bayar". Server menyimpan order di
// Upstash dan memberi tahu admin lewat Telegram. Tanpa secret karena
// APK publik tidak bisa menyimpan secret; perlindungan dari validasi
// nominal/kode, dedupe kode order, dan batas per IP di handler.
export default async function handler(req, res) {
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
