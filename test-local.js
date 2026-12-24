// Tes lokal Aiverse v0.1 — Telegram, Redis, dan AI semuanya mock.
// Jalankan: node test-local.js
import assert from "node:assert";
import { createBot, extractFile, mdToHtml, parseSearchIntent, searchFiles } from "./lib/aiverse.js";

const ADMIN = 111;
const USER = 222;
const CHANNEL = -100999;

const calls = []; // panggilan Telegram yang tertangkap mock
let mockBotPhoto = true;
const redisData = new Map(); // hash/kv mock Upstash

async function mockFetch(url, opts = {}) {
  const body = opts.body ? JSON.parse(opts.body) : {};
  if (String(url).includes("api.telegram.org")) {
    const method = String(url).split("/").pop();
    calls.push({ method, body });
    if (method === "getUserProfilePhotos") {
      const result = mockBotPhoto
        ? { total_count: 1, photos: [[{ file_id: "PP_KECIL" }, { file_id: "PP_AIVERSE" }]] }
        : { total_count: 0, photos: [] };
      return { ok: true, status: 200, json: async () => ({ ok: true, result }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  }
  if (String(url).includes("ai-gateway.kilo.ai")) {
    assert.equal(opts.headers.Authorization, undefined, "Kilo gratis tidak boleh dikirimi Authorization");
    assert.equal(body.model, "kilo-auto/free");
    const last = body.messages[body.messages.length - 1].content;
    return {
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: `Jawaban AI untuk: ${last}` } }] }),
    };
  }
  if (String(url).includes("upstash")) {
    const [cmd, key, field, value] = body;
    let result = null;
    if (cmd === "HSET") {
      if (!redisData.has(key)) redisData.set(key, new Map());
      redisData.get(key).set(field, value);
      result = 1;
    } else if (cmd === "HGET") {
      result = redisData.get(key)?.get(field) ?? null;
    } else if (cmd === "HDEL") {
      result = redisData.get(key)?.delete(field) ? 1 : 0;
    } else if (cmd === "HGETALL") {
      result = [...(redisData.get(key) || new Map())].flat();
    } else if (cmd === "GET") {
      result = redisData.get(key) ?? null;
    } else if (cmd === "SET") {
      if (value === "NX" && redisData.has(key)) {
        result = null;
      } else {
        redisData.set(key, field);
        result = "OK";
      }
    } else if (cmd === "DEL") {
      result = redisData.delete(key) ? 1 : 0;
    }
    return { ok: true, status: 200, json: async () => ({ result }) };
  }
  throw new Error(`URL tidak dikenal di mock: ${url}`);
}

const bot = createBot({
  env: {
    TELEGRAM_BOT_TOKEN: "123456:test-token",
    ADMIN_IDS: String(ADMIN),
    STORAGE_CHANNEL_ID: String(CHANNEL),
    UPSTASH_REDIS_REST_URL: "https://mock.upstash.io",
    UPSTASH_REDIS_REST_TOKEN: "mock-token",
    AI_PROVIDER: "kilo",
  },
  fetchImpl: mockFetch,
});

const msg = (fromId, text, extra = {}) => ({
  message: {
    message_id: Math.floor(Math.random() * 1e9),
    chat: { id: fromId, type: "private" },
    from: { id: fromId, first_name: "Tes" },
    text,
    ...extra,
  },
});
const lastCall = (method) => [...calls].reverse().find((c) => c.method === method);

// 1. File masuk channel gudang -> terindeks otomatis (kasus screenshot: 1,01 GB, 480)
await bot.handleUpdate({
  channel_post: {
    message_id: 10,
    chat: { id: CHANNEL, type: "channel", title: "Aiverse Storage" },
    video: {
      file_id: "FILE_ENDGAME",
      file_unique_id: "uniq-endgame",
      file_name: "avengers-endgame-2019.mp4",
      mime_type: "video/mp4",
      file_size: 1084479242,
      width: 854,
      height: 480,
      duration: 11090,
    },
    caption: "Title: Avengers: Endgame (2019)\nQuality: 480\nResolution: 854x480",
  },
});
let files = await bot.store.allFiles();
assert.equal(files.length, 1, "channel_post harus terindeks");
assert.equal(files[0].title, "Avengers: Endgame (2019)");
assert.equal(files[0].quality, "480");
assert.equal(files[0].duration, 11090);
const endgameId = files[0].id;
console.log("lulus 1: auto-index channel gudang");

// 2. Channel lain tidak diindeks (STORAGE_CHANNEL_ID terkunci)
await bot.handleUpdate({
  channel_post: {
    message_id: 11,
    chat: { id: -100555, type: "channel", title: "Channel Orang" },
    document: { file_id: "X", file_unique_id: "uniq-x", file_name: "x.zip", file_size: 10 },
  },
});
assert.equal((await bot.store.allFiles()).length, 1, "channel lain tidak boleh masuk index");
console.log("lulus 2: hanya channel gudang yang diindeks");

// 3. /cari menampilkan tombol hasil
calls.length = 0;
await bot.handleUpdate(msg(USER, "/cari avengers endgame"));
const searchMsg = lastCall("sendMessage");
assert.ok(searchMsg.body.reply_markup.inline_keyboard[0][0].callback_data === `dl:${endgameId}`);
console.log("lulus 3: /cari memberi tombol unduh");

// 4. Ketuk tombol -> file terkirim memakai file_id (tanpa unggah ulang)
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb1",
    from: { id: USER },
    data: `dl:${endgameId}`,
    message: { chat: { id: USER, type: "private" } },
  },
});
const sent = lastCall("sendVideo");
assert.equal(sent.body.video, "FILE_ENDGAME");
assert.ok(sent.body.caption.includes("Avengers: Endgame"));
assert.ok(sent.body.caption.includes("1,01 GB"));
console.log("lulus 4: tombol mengunduh file dari gudang");

// 5. Bahasa biasa dikenali sebagai pencarian, bukan dilempar ke AI
assert.equal(parseSearchIntent("carikan avengers endgame 480"), "avengers endgame 480");
calls.length = 0;
await bot.handleUpdate(msg(USER, "carikan avengers endgame 480"));
assert.ok(lastCall("sendMessage").body.reply_markup, "bahasa biasa harus jadi pencarian");
console.log("lulus 5: maksud bahasa biasa dikenali");

// 6. Chat bebas dijawab AI (Kilo tanpa key), pesan "lagi mikir" diubah jadi jawaban
calls.length = 0;
await bot.handleUpdate(msg(USER, "jelaskan lubang hitam"));
assert.ok(calls.some((c) => c.method === "sendMessage" && c.body.text.includes("lagi mikir")));
assert.ok(lastCall("editMessageText").body.text.includes("Jawaban AI untuk: jelaskan lubang hitam"));
console.log("lulus 6: chat AI jalan");

// 7. Pengguna biasa kirim file -> ditolak, tidak masuk index
calls.length = 0;
await bot.handleUpdate(msg(USER, "", {
  document: { file_id: "JAHAT", file_unique_id: "uniq-jahat", file_name: "jahat.zip", file_size: 5 },
}));
assert.equal((await bot.store.allFiles()).length, 1, "file pengguna biasa tidak boleh terindeks");
assert.ok(lastCall("sendMessage").body.text.includes("hanya bisa ditambahkan admin"));
console.log("lulus 7: unggahan pengguna biasa ditolak");

// 8. Admin kirim file langsung ke bot -> terindeks
await bot.handleUpdate(msg(ADMIN, "", {
  document: { file_id: "FILE_APK", file_unique_id: "uniq-apk", file_name: "zona-penyintas-v0.5.0.apk", file_size: 38666240 },
  caption: "Zona Penyintas v0.5.0",
}));
files = await bot.store.allFiles();
assert.equal(files.length, 2, "file admin harus terindeks");
console.log("lulus 8: admin bisa menambah file langsung");

// 9. Deep link /start dl_<id> langsung mengirim file
calls.length = 0;
await bot.handleUpdate(msg(USER, `/start dl_${endgameId}`));
assert.equal(lastCall("sendVideo").body.video, "FILE_ENDGAME");
console.log("lulus 9: deep link unduh langsung");

// 10. /hapus khusus admin
calls.length = 0;
await bot.handleUpdate(msg(USER, `/hapus ${endgameId}`));
assert.ok(lastCall("sendMessage").body.text.includes("khusus admin"));
assert.equal((await bot.store.allFiles()).length, 2);
await bot.handleUpdate(msg(ADMIN, "/hapus zona penyintas"));
assert.equal((await bot.store.allFiles()).length, 1, "admin bisa menghapus dari index");
console.log("lulus 10: /hapus terkunci admin");

// 11. Pencarian tidak ngawur untuk judul yang tidak ada
assert.equal(searchFiles(files, "film yang tidak ada sama sekali").length, 0);
calls.length = 0;
await bot.handleUpdate(msg(USER, "/cari film yang tidak ada sama sekali"));
assert.ok(lastCall("sendMessage").body.text.includes("tidak ketemu"));
assert.equal(mdToHtml("**tebal** dan `kode` <x>"), "<b>tebal</b> dan <code>kode</code> &lt;x&gt;");
console.log("lulus 11: hasil kosong dijawab jujur");

// 12. Forward dari channel memberi tahu ID channel gudang
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "", {
  forward_origin: { type: "channel", chat: { id: CHANNEL, type: "channel", title: "Aiverse Storage" } },
}));
assert.ok(lastCall("sendMessage").body.text.includes(String(CHANNEL)));
console.log("lulus 12: ID channel bisa ditemukan lewat forward");

// 13. Ekstraksi foto mengambil ukuran terbesar
const photo = extractFile({
  chat: { id: 1 },
  message_id: 2,
  photo: [
    { file_id: "kecil", file_unique_id: "u1", width: 90, height: 90 },
    { file_id: "besar", file_unique_id: "u2", width: 1280, height: 720, file_size: 123456 },
  ],
  caption: "Poster Aiverse",
});
assert.equal(photo.fileId, "besar");
console.log("lulus 13: foto terbesar yang disimpan");

// 14. Update yang sama dikirim ulang Telegram -> diproses sekali saja
calls.length = 0;
const dup = { update_id: 424242, ...msg(USER, "/list") };
await bot.handleUpdate(dup);
await bot.handleUpdate(dup);
assert.equal(calls.filter((c) => c.method === "sendMessage").length, 1);
console.log("lulus 14: webhook duplikat tidak diproses dua kali");

// 15. Tree pendek + status ringkas + judul bersih dari penanda kualitas
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "", {
  document: { file_id: "FILE_BC", file_unique_id: "uniq-bc", file_name: "blackclover-s2-11-480p.mkv", file_size: 78970880 },
}));
const indexedText = lastCall("sendMessage").body.text;
assert.ok(indexedText.includes("├ blackclover-s2-11 [480]"), indexedText);
assert.ok(indexedText.includes("├ Ukuran: 75,31 MB"), indexedText);
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/status"));
const statusText = lastCall("sendMessage").body.text;
assert.ok(statusText.includes("Status Aiverse v0.1.7"), statusText);
assert.ok(statusText.includes("├ File: "), statusText);
assert.ok(statusText.includes("├ Index: Upstash • persisten"), statusText);
assert.ok(statusText.includes("├ Channel: terkunci •••0999"), statusText);
assert.ok(statusText.includes("└ AI: kilo-auto/free"), statusText);
assert.ok(!statusText.includes("├──") && !statusText.includes("└──"), statusText);
console.log("lulus 15: tree pendek dan status ringkas");

// 16. Setiap /start dibuka foto PP bot + caption tree + tombol
calls.length = 0;
await bot.handleUpdate(msg(USER, "/start"));
const startPhoto = lastCall("sendPhoto");
assert.ok(startPhoto, "/start harus mengirim foto");
assert.equal(startPhoto.body.photo, "PP_AIVERSE");
assert.ok(startPhoto.body.caption.includes("Assistant Intelligent Multiverse"));
assert.ok(startPhoto.body.caption.includes("└ ketik bebas — tanya AI"));
assert.equal(startPhoto.body.reply_markup.inline_keyboard[0].length, 2);
// PP tidak ada: /start tetap dijawab teks, tidak error
mockBotPhoto = false;
calls.length = 0;
const botTanpaPp = createBot({
  env: { TELEGRAM_BOT_TOKEN: "123456:test-token", ADMIN_IDS: String(ADMIN) },
  fetchImpl: mockFetch,
});
await botTanpaPp.handleUpdate(msg(333, "/start"));
assert.ok(lastCall("sendMessage").body.text.includes("Aiverse"));
mockBotPhoto = true;
console.log("lulus 16: /start berfoto PP dengan cadangan teks");

console.log("\nSemua tes Aiverse v0.1.7 lulus.");
