import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// API worker di VM Muse digabung satu function lewat rewrite
// vercel.json: /api/studio (x-studio-secret), /api/dl-worker dan
// /api/modder-worker (x-downloader-secret). URL dan header tidak
// berubah; penggabungan menghemat kuota 12 function paket Hobby.
const ROUTES = {
  studio: { header: "x-studio-secret", label: "Studio", run: (body) => bot.handleStudioApi(body) },
  "dl-worker": { header: "x-downloader-secret", label: "Worker API", run: (body) => bot.handleDownloadWorker(body) },
  "modder-worker": { header: "x-downloader-secret", label: "Worker Modder", run: (body) => bot.handleModderWorker(body) },
};

export default async function handler(req, res) {
  const route = ROUTES[String(req.query?.route || "")];
  if (!route) {
    res.status(404).json({ ok: false, error: "Route worker tidak dikenal" });
    return;
  }
  if (req.method !== "POST") {
    res.status(405).json({ ok: false, error: "Pakai POST" });
    return;
  }
  try {
    const secret = req.headers[route.header]
      || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const { status, body } = await route.run({ ...(req.body || {}), secret });
    res.status(status).json(body);
  } catch (err) {
    console.error(`Aiverse ${route.label} error:`, err);
    res.status(500).json({ ok: false, error: `${route.label} lagi bermasalah` });
  }
}
