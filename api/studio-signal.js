import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// Sinyal publik Studio untuk watcher di komputer Muse: hanya ID job
// antrean/revisi dan hitungan status, tanpa judul/fileId/data pribadi.
// Sengaja tanpa secret supaya hook bisa mengeceknya tanpa kredensial.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Pakai GET" });
    return;
  }
  try {
    const { status, body } = await bot.handleStudioSignal();
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse studio-signal error:", err);
    res.status(500).json({ ok: false, error: "Sinyal Studio lagi bermasalah, coba lagi" });
  }
}
