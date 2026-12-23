// Pasang webhook Aiverse ke Telegram + daftar perintah bot.
// Pakai di Termux/komputer sendiri, token TIDAK lewat chat:
//
//   set -x TELEGRAM_BOT_TOKEN 'token-dari-botfather'
//   set -x WEBHOOK_SECRET 'kata-rahasia-yang-sama-dengan-di-vercel'
//   node scripts/set-webhook.mjs https://aiverse-kamu.vercel.app
//
const base = (process.argv[2] || "").replace(/\/$/, "");
const token = process.env.TELEGRAM_BOT_TOKEN || "";
const secret = process.env.WEBHOOK_SECRET || "";

if (!base || !token) {
  console.error("Pakai: node scripts/set-webhook.mjs https://alamat-vercel-kamu.vercel.app");
  console.error("Dan pastikan TELEGRAM_BOT_TOKEN sudah diisi di environment.");
  process.exit(1);
}

async function tg(method, payload) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(`${method} gagal: ${data.description || res.status}`);
  return data.result;
}

const webhook = await tg("setWebhook", {
  url: `${base}/api/webhook`,
  secret_token: secret || undefined,
  allowed_updates: ["message", "channel_post", "edited_channel_post", "callback_query"],
  drop_pending_updates: true,
});
console.log("setWebhook:", webhook);

await tg("setMyCommands", {
  commands: [
    { command: "start", description: "Mulai Aiverse" },
    { command: "cari", description: "Cari file di gudang, contoh: /cari avengers endgame" },
    { command: "list", description: "File terbaru di gudang" },
    { command: "ai", description: "Tanya AI" },
    { command: "lupa", description: "Hapus ingatan percakapan AI" },
    { command: "myid", description: "Lihat ID Telegram kamu" },
    { command: "help", description: "Bantuan" },
  ],
});
console.log("setMyCommands: ok");

const me = await tg("getMe", {});
console.log(`Bot siap: @${me.username} (${me.first_name})`);
console.log("Tes sekarang: buka bot-nya, ketik /start lalu /myid");
