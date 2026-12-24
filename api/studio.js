import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// API worker Studio: dipakai dapur produksi di komputer Muse untuk
// membaca antrean dan mengubah status job. Wajib header
// x-studio-secret yang sama dengan env STUDIO_WORKER_SECRET.
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const secret = req.headers["x-studio-secret"]
      || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const { status, body } = await bot.handleStudioApi({ ...(req.body || {}), secret });
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse studio error:", err);
    res.status(500).json({ ok: false, error: "Studio lagi bermasalah, coba lagi" });
  }
}
