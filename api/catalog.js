import { createBot } from "../lib/aiverse.js";

const bot = createBot();

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const { status, body } = await bot.handleCatalog(req.body || {});
    res.status(status).json(body);
  } catch (err) {
    console.error("Aiverse catalog error:", err);
    res.status(500).json({ ok: false, error: "Katalog lagi bermasalah, coba lagi" });
  }
}
