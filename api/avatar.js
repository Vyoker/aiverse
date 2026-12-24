import { createBot } from "../lib/aiverse.js";

const bot = createBot();

// PP bot Aiverse untuk header Mini App. Gambar diambil server dari
// Telegram; token bot tidak ada di URL/respons. PP bersifat publik,
// jadi boleh di-cache CDN/browser sebentar.
export default async function handler(req, res) {
  try {
    const avatar = await bot.serveAvatar();
    if (!avatar) {
      res.status(404).json({ ok: false, error: "Foto profil bot belum tersedia" });
      return;
    }
    res.setHeader("Content-Type", avatar.contentType);
    res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    res.status(200).send(avatar.buffer);
  } catch (err) {
    console.error("Aiverse avatar error:", err);
    res.status(502).json({ ok: false, error: "Foto profil gagal diambil" });
  }
}
