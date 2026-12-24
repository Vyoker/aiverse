import { createBot } from "../lib/aiverse.js";

const bot = createBot();

export default async function handler(req, res) {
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
}
