import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// API Mini App tab Downloader (beta admin): probe, download, status,
// history. Semua aksi memvalidasi initData Telegram di server.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const { status, body } = await bot.handleDownload(req.body || {});
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse download error:", err);
    res.status(500).json({ ok: false, error: "Downloader lagi bermasalah, coba lagi" });
  }
}
