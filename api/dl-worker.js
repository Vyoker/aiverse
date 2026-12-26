import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// API worker downloader di VM Muse: list, claim, update, probe-done,
// chunk, finalize. Wajib header x-downloader-secret yang sama dengan
// env DOWNLOADER_WORKER_SECRET.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const secret = req.headers["x-downloader-secret"]
      || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const { status, body } = await bot.handleDownloadWorker({ ...(req.body || {}), secret });
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse dl-worker error:", err);
    res.status(500).json({ ok: false, error: "Worker API lagi bermasalah" });
  }
}
