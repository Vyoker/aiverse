import { createBot } from "../lib/aiverse.js";

const bot = createBot();

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.status(200).json({ ok: true, service: "Aiverse", version: bot.version });
    return;
  }
  const secret = process.env.WEBHOOK_SECRET || "";
  if (secret && req.headers["x-telegram-bot-api-secret-token"] !== secret) {
    res.status(401).json({ ok: false, error: "secret tidak cocok" });
    return;
  }
  try {
    await bot.handleUpdate(req.body || {});
  } catch (err) {
    // Tetap balas 200 supaya Telegram tidak mengulang update yang sama terus.
    console.error("Aiverse webhook error:", err);
  }
  res.status(200).json({ ok: true });
}
