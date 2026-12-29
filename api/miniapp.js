import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// API Mini App digabung satu function lewat rewrite vercel.json:
// /api/catalog dan /api/download. Semua aksi tetap memvalidasi
// initData Telegram di server; URL publik tidak berubah.
const ROUTES = {
  catalog: { label: "Katalog", run: (body) => bot.handleCatalog(body) },
  download: { label: "Downloader", run: (body) => bot.handleDownload(body) },
};

export default async function handler(req, res) {
  const route = ROUTES[String(req.query?.route || "")];
  if (!route) {
    res.status(404).json({ ok: false, error: "Route Mini App tidak dikenal" });
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const { status, body } = await route.run(req.body || {});
    res.status(status).json(body);
  } catch (err) {
    console.error(`Aiverse ${route.label} error:`, err);
    res.status(500).json({ ok: false, error: `${route.label} lagi bermasalah, coba lagi` });
  }
}
