import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// Sinyal publik Mode Modder untuk watcher di VM Muse: hanya ID job
// antrean dan hitungan status, tanpa nama file/fileId/data pribadi.
export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.status(405).json({ ok: false, error: "Pakai GET" });
    return;
  }
  try {
    const { status, body } = await bot.handleModderSignal();
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse modder-signal error:", err);
    res.status(500).json({ ok: false, error: "Sinyal Modder lagi bermasalah, coba lagi" });
  }
}
