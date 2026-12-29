// Tes lokal Aiverse v0.6.9 — Telegram, Redis, dan AI semuanya mock.
// Jalankan: node test-local.js
import assert from "node:assert";
import { createHmac } from "node:crypto";
import {
  createBot, extractFile, guessCategory, mdToHtml, parseFeatureIntent, parseScheduleIntent, parseSearchIntent, parseStudioCaption,
  searchFiles, validateInitData,
} from "./lib/aiverse.js";
import { MINIAPP_HTML } from "./lib/miniapp-page.js";
import { normalizeProbe, parseMediaUrl } from "./lib/downloader.js";

const ADMIN = 111;
const USER = 222;
const CHANNEL = -100999;
const STUDIO_CHANNEL = -100888;

const calls = []; // panggilan Telegram yang tertangkap mock
let mockBotPhoto = true;
let lastAiSystemPrompt = "";
const redisData = new Map(); // hash/kv mock Upstash

async function mockFetch(url, opts = {}) {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const body = isForm ? { form: true } : (opts.body ? JSON.parse(opts.body) : {});
  if (String(url).includes("api.telegram.org/file/bot")) {
    calls.push({ method: "downloadFile", body: { url: String(url) } });
    return {
      ok: true, status: 200,
      headers: { get: () => "application/octet-stream" },
      arrayBuffer: async () => new TextEncoder().encode("JPEG-POSTER").buffer,
      json: async () => ({}),
    };
  }
  if (String(url).includes("api.telegram.org")) {
    const method = String(url).split("/").pop();
    calls.push({ method, body });
    if (method === "getUserProfilePhotos") {
      const result = mockBotPhoto
        ? { total_count: 1, photos: [[{ file_id: "PP_KECIL" }, { file_id: "PP_AIVERSE" }]] }
        : { total_count: 0, photos: [] };
      return { ok: true, status: 200, json: async () => ({ ok: true, result }) };
    }
    if (method === "getFile") {
      return { ok: true, status: 200, json: async () => ({ ok: true, result: { file_path: "photos/poster.jpg" } }) };
    }
    if (isForm) {
      return { ok: true, status: 200, json: async () => ({ ok: true, result: {
        message_id: 2, video: { file_id: "FILE_DL_HASIL" }, audio: { file_id: "FILE_DL_AUDIO" },
      } }) };
    }
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 1 } }) };
  }
  if (String(url).includes("ai-gateway.kilo.ai")) {
    assert.equal(opts.headers.Authorization, undefined, "Kilo gratis tidak boleh dikirimi Authorization");
    assert.equal(body.model, "kilo-auto/free");
    lastAiSystemPrompt = body.messages[0].content;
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
    } else if (cmd === "INCRBY") {
      const next = Number(redisData.get(key) || 0) + Number(field);
      redisData.set(key, String(next));
      result = next;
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
    STUDIO_CHANNEL_ID: String(STUDIO_CHANNEL),
    STUDIO_WORKER_SECRET: "studio-secret-test",
    DOWNLOADER_WORKER_SECRET: "rahasia-worker-dl-tes",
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
assert.ok(lastCall("sendMessage").body.text.includes("beta undangan"));
console.log("lulus 7: unggahan pengguna biasa ditolak");

// 8. Admin kirim file langsung ke bot -> terindeks
await bot.handleUpdate(msg(ADMIN, "", {
  document: { file_id: "FILE_APK", file_unique_id: "uniq-apk", file_name: "zona-penyintas-v0.5.0.zip", file_size: 38666240 },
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
assert.ok(statusText.includes("Status Aiverse v0.6.9"), statusText);
assert.ok(statusText.includes("├ File: "), statusText);
assert.ok(statusText.includes("├ Index: Upstash • persisten"), statusText);
assert.ok(statusText.includes("├ Channel: terkunci •••0999"), statusText);
assert.ok(statusText.includes("├ AI: kilo-auto/free"), statusText);
assert.ok(statusText.includes("└ Studio: terkunci •••0888 • antrean aktif 0"), statusText);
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
assert.equal(startPhoto.body.reply_markup.inline_keyboard[0][0].text, "Buka Katalog");
assert.equal(
  startPhoto.body.reply_markup.inline_keyboard[0][0].web_app.url,
  "https://aiverse-six.vercel.app/api/app",
);
assert.equal(startPhoto.body.reply_markup.inline_keyboard[1].length, 2);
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

// 17. Kategori + thumbnail terekstrak; caption Kategori menang
const animeFile = extractFile({
  chat: { id: CHANNEL }, message_id: 20,
  video: {
    file_id: "FILE_ANIME", file_unique_id: "uniq-anime",
    file_name: "judul-apa-saja.mkv", mime_type: "video/x-matroska",
    file_size: 200000000, width: 1280, height: 720, duration: 1400,
    thumbnail: { file_id: "THUMB_ANIME", file_unique_id: "uthumb", width: 320, height: 180 },
  },
  caption: "Title: Judul Apa Saja\nQuality: 720\nKategori: Anime",
});
assert.equal(animeFile.category, "Anime");
assert.equal(animeFile.thumbFileId, "THUMB_ANIME");
await bot.store.putFile(animeFile);
assert.equal(guessCategory({ kind: "document", fileName: "game.apk" }), "APK");
assert.equal(guessCategory({ kind: "audio", fileName: "lagu.mp3" }), "Musik");
assert.equal(guessCategory({ kind: "document", fileName: "buku.pdf" }), "Dokumen");
assert.equal(guessCategory({ kind: "video", title: "Black Clover S2 E11" }), "Anime");
assert.equal(guessCategory({ kind: "video", title: "Avengers Endgame" }), "Film");
// File lama tanpa kategori/thumbnail tetap bisa ditebak kategorinya
assert.equal(guessCategory({ kind: "video", title: "Film Lama", category: null }), "Film");
console.log("lulus 17: kategori dan thumbnail katalog");

// Pembuat initData sah seperti yang dikirim Telegram Mini App
function makeInitData(user, token = "123456:test-token", authDate = Math.floor(Date.now() / 1000)) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: "AAEtest",
    user: JSON.stringify(user),
  });
  const pairs = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort();
  const secret = createHmac("sha256", "WebAppData").update(token).digest();
  const hash = createHmac("sha256", secret).update(pairs.join("\n")).digest("hex");
  params.set("hash", hash);
  return params.toString();
}
const userInit = makeInitData({ id: USER, first_name: "Tes", username: "tesuser" });

// 18. initData sah diterima, palsu/kedaluwarsa ditolak
assert.equal(validateInitData(userInit, "123456:test-token")?.id, USER);
assert.equal(validateInitData(userInit, "token-lain"), null);
assert.equal(validateInitData(userInit.replace("Tes", "Hax"), "123456:test-token"), null);
assert.equal(
  validateInitData(makeInitData({ id: USER }, "123456:test-token", Math.floor(Date.now() / 1000) - 90000), "123456:test-token"),
  null,
);
assert.equal(validateInitData("", "123456:test-token"), null);
console.log("lulus 18: validasi initData Mini App");

// 19. Katalog list aman: tanpa fileId/token, poster bertanda tangan
const listRes = await bot.handleCatalog({ initData: userInit, action: "list" });
assert.equal(listRes.status, 200);
assert.equal(listRes.body.version, "0.6.9");
const listJson = JSON.stringify(listRes.body);
assert.ok(!listJson.includes("FILE_ANIME") && !listJson.includes("THUMB_ANIME"), listJson);
assert.ok(!listJson.includes("test-token") && !listJson.includes("fileId"), listJson);
const animeItem = listRes.body.files.find((f) => f.id === animeFile.id);
assert.equal(animeItem.category, "Anime");
assert.ok(animeItem.poster.startsWith("/api/thumb?f="), animeItem.poster);
const badList = await bot.handleCatalog({ initData: "palsu", action: "list" });
assert.equal(badList.status, 401);
// Proxy poster: tanda tangan sah melayani gambar, palsu ditolak
const posterUrl = new URL(animeItem.poster, "https://contoh.test");
const thumb = await bot.serveThumb(Object.fromEntries(posterUrl.searchParams));
assert.equal(thumb.contentType, "image/jpeg");
assert.equal(thumb.buffer.toString(), "JPEG-POSTER");
assert.equal(await bot.serveThumb({ f: animeFile.id, exp: posterUrl.searchParams.get("exp"), sig: "palsu" }), null);
console.log("lulus 19: katalog aman dan proxy poster bertanda tangan");

// 20. Aksi send mengantar file ke chat pribadi pengguna
calls.length = 0;
const sendRes = await bot.handleCatalog({ initData: userInit, action: "send", fileId: animeFile.id });
assert.equal(sendRes.status, 200);
assert.equal(lastCall("sendVideo").body.chat_id, USER);
assert.equal(lastCall("sendVideo").body.video, "FILE_ANIME");
const send404 = await bot.handleCatalog({ initData: userInit, action: "send", fileId: "tidak-ada" });
assert.equal(send404.status, 404);
console.log("lulus 20: katalog mengirim file ke pengguna");

// 21. Request file diteruskan ke admin
calls.length = 0;
const reqRes = await bot.handleCatalog({ initData: userInit, action: "request", title: "Film <b>Baru</b>" });
assert.equal(reqRes.status, 200);
const adminMsg = calls.find((c) => c.method === "sendMessage" && c.body.chat_id === String(ADMIN));
assert.ok(adminMsg, "admin harus menerima request");
assert.ok(adminMsg.body.text.includes("Film &lt;b&gt;Baru&lt;/b&gt;"), adminMsg.body.text);
const reqBad = await bot.handleCatalog({ initData: "palsu", action: "request", title: "X" });
assert.equal(reqBad.status, 401);
console.log("lulus 21: request file sampai ke admin");

// 22. /katalog memberi tombol web_app; halaman Mini App utuh
calls.length = 0;
await bot.handleUpdate(msg(USER, "/katalog"));
const katalogMsg = lastCall("sendMessage");
assert.equal(katalogMsg.body.reply_markup.inline_keyboard[0][0].text, "Buka Katalog");
assert.ok(katalogMsg.body.reply_markup.inline_keyboard[0][0].web_app.url.endsWith("/api/app"));
assert.ok(MINIAPP_HTML.includes("Katalog • Studio • Downloader"));
assert.ok(MINIAPP_HTML.includes("v0.6.9"));
assert.ok(MINIAPP_HTML.includes("telegram-web-app.js"));
assert.ok(MINIAPP_HTML.includes("Kirim ke chat saya"));
assert.ok(MINIAPP_HTML.includes("Request file"));
console.log("lulus 22: perintah /katalog dan halaman Mini App");

// 23. PP bot asli lewat serveAvatar + background animasi katalog
const avatar = await bot.serveAvatar();
assert.ok(avatar, "avatar PP bot harus tersedia");
assert.equal(avatar.contentType, "image/jpeg");
assert.equal(avatar.buffer.toString(), "JPEG-POSTER");
assert.ok(!JSON.stringify({ ct: avatar.contentType }).includes("test-token"));
// PP tidak ada: serveAvatar null, frontend fallback logo gradasi
mockBotPhoto = false;
const botAvatarKosong = createBot({
  env: { TELEGRAM_BOT_TOKEN: "123456:test-token", ADMIN_IDS: String(ADMIN) },
  fetchImpl: mockFetch,
});
assert.equal(await botAvatarKosong.serveAvatar(), null);
mockBotPhoto = true;
// Halaman memakai endpoint avatar + animasi + reduced-motion + fallback
assert.ok(MINIAPP_HTML.includes('src="/api/avatar"'), "header harus memakai PP bot");
assert.ok(MINIAPP_HTML.includes("onerror=\"this.remove()\""), "fallback PP gagal harus ada");
assert.ok(MINIAPP_HTML.includes("@keyframes drift1"), "animasi aurora harus ada");
assert.ok(MINIAPP_HTML.includes("@keyframes twinkle"), "animasi bintang harus ada");
assert.ok(MINIAPP_HTML.includes("@keyframes cardin"), "animasi masuk kartu harus ada");
assert.ok(MINIAPP_HTML.includes("prefers-reduced-motion"), "reduced-motion harus dihormati");
assert.ok(!MINIAPP_HTML.includes("test-token"), "halaman tidak boleh mengandung token");
console.log("lulus 23: PP bot avatar dan background animasi katalog");

// 24. Caption Studio terurai; rekaman channel Studio masuk antrean,
// bukan katalog, dan admin diberi tahu
const parsedStudio = parseStudioCaption(
  "Judul: Hari Pertama di Deadzone\nMisi: cari senjata\nOutput: short\nCatatan: 03:20 hampir mati",
);
assert.equal(parsedStudio.title, "Hari Pertama di Deadzone");
assert.equal(parsedStudio.game, "Project Deadzone");
assert.equal(parsedStudio.output, "short");
assert.equal(parseStudioCaption("").output, "panjang+short");
const filesBeforeStudio = (await bot.store.allFiles()).length;
calls.length = 0;
await bot.handleUpdate({
  channel_post: {
    message_id: 50,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    document: {
      file_id: "FILE_REKAMAN", file_unique_id: "uniq-rekaman",
      file_name: "deadzone-hari-pertama.mp4", mime_type: "video/mp4",
      file_size: 250000000,
    },
    caption: "Judul: Hari Pertama di Deadzone\nGame: Project Deadzone\nMisi: cari senjata sebelum malam\nOutput: panjang+short\nCatatan: 03:20 hampir mati, 07:10 dapat kapak",
  },
});
assert.equal((await bot.store.allFiles()).length, filesBeforeStudio, "rekaman Studio tidak boleh masuk katalog");
let jobs = await bot.store.allJobs();
assert.equal(jobs.length, 1, "rekaman Studio harus masuk antrean");
assert.equal(jobs[0].status, "antrean");
assert.equal(jobs[0].title, "Hari Pertama di Deadzone");
assert.equal(jobs[0].output, "panjang+short");
const studioJobId = jobs[0].id;
const studioNotice = calls.find((c) => c.method === "sendMessage" && c.body.chat_id === String(ADMIN));
assert.ok(studioNotice?.body.text.includes("Rekaman Studio masuk"), studioNotice?.body.text);
console.log("lulus 24: rekaman Studio masuk antrean, bukan katalog");

// 25. Menu Studio admin; non-beta diarahkan minta akses beta
calls.length = 0;
await bot.handleUpdate(msg(USER, "/studio"));
assert.ok(lastCall("sendMessage").body.text.includes("beta undangan"));
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/studio"));
const studioMenu = lastCall("sendMessage");
assert.ok(studioMenu.body.text.includes("Aiverse Studio"), studioMenu.body.text);
assert.ok(studioMenu.body.text.includes("Antrean aktif: 1"), studioMenu.body.text);
assert.equal(studioMenu.body.reply_markup.inline_keyboard[0][0].callback_data, "studio:antrean");
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/antrean"));
assert.ok(lastCall("sendMessage").body.text.includes("[Antrean] Hari Pertama di Deadzone"));
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-studio", from: { id: ADMIN }, data: "studio:cara",
    message: { chat: { id: ADMIN, type: "private" } },
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("Cara upload rekaman Studio"));
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-studio-user", from: { id: USER }, data: "studio:antrean",
    message: { chat: { id: USER, type: "private" } },
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("Antrean Saya"));
assert.ok(lastCall("sendMessage").body.text.includes("masih kosong"));
console.log("lulus 25: menu Studio admin dan gerbang beta klien");

// 26. API worker: secret salah ditolak, list dan update status jalan
const badWorker = await bot.handleStudioApi({ secret: "salah", action: "list" });
assert.equal(badWorker.status, 401);
const listWorker = await bot.handleStudioApi({ secret: "studio-secret-test", action: "list", status: "antrean" });
assert.equal(listWorker.status, 200);
assert.equal(listWorker.body.jobs.length, 1);
assert.equal(listWorker.body.jobs[0].fileId, "FILE_REKAMAN");
const badStatus = await bot.handleStudioApi({
  secret: "studio-secret-test", action: "update", jobId: studioJobId, status: "terbang",
});
assert.equal(badStatus.status, 400);
calls.length = 0;
const updWorker = await bot.handleStudioApi({
  secret: "studio-secret-test", action: "update", jobId: studioJobId, status: "dibedah",
});
assert.equal(updWorker.status, 200);
assert.equal(updWorker.body.job.status, "dibedah");
assert.ok(calls.some((c) => c.method === "sendMessage" && c.body.text.includes("Studio: Dibedah")));
console.log("lulus 26: API worker Studio ber-secret");

// 27. Jalur lama API worker status selesai tetap berfungsi; edit caption aman
calls.length = 0;
const doneWorker = await bot.handleStudioApi({
  secret: "studio-secret-test", action: "update", jobId: studioJobId,
  status: "selesai", resultFileId: "FILE_HASIL", resultTitle: "Hari Pertama: Hampir Mati!",
});
assert.equal(doneWorker.status, 200);
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL");
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/hasil"));
assert.ok(calls.some((c) => c.method === "sendMessage" && c.body.text.includes("Hasil Studio terakhir")));
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL");
await bot.handleUpdate({
  edited_channel_post: {
    message_id: 50,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    document: {
      file_id: "FILE_REKAMAN", file_unique_id: "uniq-rekaman",
      file_name: "deadzone-hari-pertama.mp4", mime_type: "video/mp4",
      file_size: 250000000,
    },
    caption: "Judul: Hari Pertama di Deadzone (revisi caption)\nOutput: panjang",
  },
});
jobs = await bot.store.allJobs();
assert.equal(jobs.length, 1, "edit caption tidak boleh membuat job baru");
assert.equal(jobs[0].status, "selesai", "edit caption tidak boleh mengulang produksi");
assert.equal(jobs[0].resultFileId, "FILE_HASIL");
console.log("lulus 27: status selesai lama terkirim dan edit caption aman");

// 28. Forward channel Studio memberi tahu env yang benar
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "", {
  forward_origin: { type: "channel", chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" } },
}));
assert.ok(lastCall("sendMessage").body.text.includes("STUDIO_CHANNEL_ID"));
assert.ok(lastCall("sendMessage").body.text.includes(String(STUDIO_CHANNEL)));
console.log("lulus 28: ID channel Studio bisa ditemukan lewat forward");

// 29. Hasil diupload balik ke channel Studio masuk preview menunggu
// persetujuan (bukan langsung selesai), bukan antrean baru
calls.length = 0;
await bot.handleUpdate({
  channel_post: {
    message_id: 60,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    video: {
      file_id: "FILE_HASIL_BALIK", file_unique_id: "uniq-hasil-balik",
      file_name: "short-final.mp4", mime_type: "video/mp4", file_size: 12000000,
      duration: 48, width: 1080, height: 1920,
    },
    caption: `Hasil: ${studioJobId}\nJudul Hasil: Lagi Latihan, Zombie Datang!`,
  },
});
jobs = await bot.store.allJobs();
assert.equal(jobs.length, 1, "hasil balik tidak boleh membuat job baru");
assert.equal(jobs[0].status, "preview", "hasil balik harus berhenti di preview");
assert.equal(jobs[0].resultFileId, "FILE_HASIL_BALIK");
assert.equal(jobs[0].resultTitle, "Lagi Latihan, Zombie Datang!");
assert.equal(jobs[0].resultSize, 12000000);
assert.ok(calls.some((c) => c.method === "sendMessage"
  && c.body.text.includes("Preview Studio siap — menunggu persetujuan")));
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL_BALIK");
assert.deepEqual(
  lastCall("sendVideo").body.reply_markup.inline_keyboard[0].map((b) => [b.text, b.callback_data]),
  [["Setujui", `studio:setujui:${studioJobId}`], ["Revisi", `studio:revisi:${studioJobId}`]],
);
// File hasil yang sama diupload ulang: tidak mengulang notifikasi preview
calls.length = 0;
await bot.handleUpdate({
  channel_post: {
    message_id: 61,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    video: {
      file_id: "FILE_HASIL_BALIK", file_unique_id: "uniq-hasil-balik",
      file_name: "short-final.mp4", mime_type: "video/mp4", file_size: 12000000,
    },
    caption: `Hasil: ${studioJobId}`,
  },
});
assert.equal(calls.length, 0, "hasil sama tidak boleh mengulang notifikasi");
// /hasil saat preview ikut membawa tombol Setujui/Revisi
await bot.handleUpdate(msg(ADMIN, "/hasil"));
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL_BALIK");
assert.equal(
  lastCall("sendVideo").body.reply_markup.inline_keyboard[0][0].callback_data,
  `studio:setujui:${studioJobId}`,
);
console.log("lulus 29: hasil balik masuk preview dengan tombol persetujuan");

// 30. Callback Revisi -> status revisi + minta catatan; non-admin ditolak
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-revisi-user", from: { id: USER }, data: `studio:setujui:${studioJobId}`,
    message: { chat: { id: USER, type: "private" } },
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("bukan milikmu"));
assert.equal((await bot.store.getJob(studioJobId)).status, "preview", "non-pemilik tidak boleh menyetujui");
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-revisi", from: { id: ADMIN }, data: `studio:revisi:${studioJobId}`,
    message: { chat: { id: ADMIN, type: "private" } },
  },
});
assert.equal((await bot.store.getJob(studioJobId)).status, "revisi");
assert.ok(lastCall("sendMessage").body.text.includes("catatan revisi"));
console.log("lulus 30: callback revisi jalan, non-admin ditolak");

// 31. Sinyal publik Studio: hanya ID antrean/revisi + hitungan,
// tanpa judul, fileId, caption, atau data pribadi
await bot.handleUpdate({
  channel_post: {
    message_id: 70,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    document: {
      file_id: "FILE_REKAMAN2", file_unique_id: "uniq-rekaman2",
      file_name: "deadzone-hari-kedua.mp4", mime_type: "video/mp4",
      file_size: 180000000,
    },
    caption: "Judul: Hari Kedua Rahasia\nOutput: short",
  },
});
jobs = await bot.store.allJobs();
const studioJob2Id = jobs.find((j) => j.id !== studioJobId).id;
const signal = await bot.handleStudioSignal();
assert.equal(signal.status, 200);
assert.equal(signal.body.ok, true);
assert.equal(signal.body.version, "0.6.9");
assert.deepEqual(signal.body.antrean, [studioJob2Id]);
assert.deepEqual(signal.body.revisi, [studioJobId]);
assert.deepEqual(signal.body.jadwal, []);
assert.deepEqual(signal.body.counts, {
  total: 2, antrean: 1, preview: 0, revisi: 1, disetujui: 0, jadwal: 0, selesai: 0, gagal: 0,
});
const signalJson = JSON.stringify(signal.body);
assert.ok(!signalJson.includes("Hari Kedua Rahasia"), signalJson);
assert.ok(!signalJson.includes("FILE_") && !signalJson.includes("fileId"), signalJson);
assert.ok(!signalJson.includes("caption") && !signalJson.includes("Judul"), signalJson);
console.log("lulus 31: sinyal Studio hanya ID dan hitungan");

// 32. Hasil revisi baru (file beda) masuk preview lagi dengan tombol
calls.length = 0;
await bot.handleUpdate({
  channel_post: {
    message_id: 62,
    chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    video: {
      file_id: "FILE_HASIL_REVISI", file_unique_id: "uniq-hasil-revisi",
      file_name: "short-final-v2.mp4", mime_type: "video/mp4", file_size: 12500000,
      duration: 48, width: 1080, height: 1920,
    },
    caption: `Hasil: ${studioJobId}\nJudul Hasil: Lagi Latihan, Zombie Datang! (v2)`,
  },
});
const revisedJob = await bot.store.getJob(studioJobId);
assert.equal(revisedJob.status, "preview", "hasil revisi harus preview lagi");
assert.equal(revisedJob.resultFileId, "FILE_HASIL_REVISI");
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL_REVISI");
assert.equal(
  lastCall("sendVideo").body.reply_markup.inline_keyboard[0][1].callback_data,
  `studio:revisi:${studioJobId}`,
);
console.log("lulus 32: hasil revisi baru kembali ke preview");

// 33. Callback Setujui -> disetujui + konfirmasi hold; job asing jujur
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-setujui", from: { id: ADMIN }, data: `studio:setujui:${studioJobId}`,
    message: { chat: { id: ADMIN, type: "private" } },
  },
});
assert.equal((await bot.store.getJob(studioJobId)).status, "disetujui");
const approveText = lastCall("sendMessage").body.text;
assert.ok(approveText.includes("disetujui"), approveText);
assert.ok(approveText.includes("di-hold"), approveText);
assert.ok(approveText.includes("menunggu perintah Alfi"), approveText);
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-asing", from: { id: ADMIN }, data: "studio:setujui:job-0000000000",
    message: { chat: { id: ADMIN, type: "private" } },
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("tidak ketemu"));
// /hasil sesudah disetujui: video tetap bisa diputar, tanpa tombol lagi
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/hasil"));
assert.equal(lastCall("sendVideo").body.video, "FILE_HASIL_REVISI");
assert.equal(lastCall("sendVideo").body.reply_markup, undefined);
console.log("lulus 33: callback setujui meng-hold hasil");

// 34. API worker update preview + resultFileId mengirim video bertombol
calls.length = 0;
const previewWorker = await bot.handleStudioApi({
  secret: "studio-secret-test", action: "update", jobId: studioJob2Id,
  status: "preview", resultFileId: "FILE_PREVIEW_API",
  resultTitle: "Hari Kedua: Preview", resultSize: 9000000,
});
assert.equal(previewWorker.status, 200);
assert.equal(previewWorker.body.job.status, "preview");
assert.equal(previewWorker.body.job.resultSize, 9000000);
assert.ok(calls.some((c) => c.method === "sendMessage"
  && c.body.text.includes("Preview Studio siap — menunggu persetujuan")));
assert.equal(lastCall("sendVideo").body.video, "FILE_PREVIEW_API");
assert.deepEqual(
  lastCall("sendVideo").body.reply_markup.inline_keyboard[0].map((b) => b.callback_data),
  [`studio:setujui:${studioJob2Id}`, `studio:revisi:${studioJob2Id}`],
);
console.log("lulus 34: API worker preview mengirim video bertombol");

// 35. Perintah jadwal bahasa biasa dikenali sebelum chat AI generik
const jumatMalam = new Date("2026-12-25T14:14:00.000Z"); // 21.14 WIB
const selasa = parseScheduleIntent("Jadwal hari selasa jam 11 pagi di 3 platform", jumatMalam);
assert.equal(selasa.scheduleAt, "2026-12-29T04:00:00.000Z");
assert.deepEqual(selasa.platforms, ["youtube", "tiktok", "threads"]);
assert.equal(selasa.label, "Selasa, 29 Desember 2026 pukul 11.00 WIB");
const besokMalam = parseScheduleIntent("jadwalkan besok jam 19 malam di youtube dan tiktok", jumatMalam);
assert.equal(besokMalam.scheduleAt, "2026-12-26T12:00:00.000Z");
assert.deepEqual(besokMalam.platforms, ["youtube", "tiktok"]);
const eksplisit = parseScheduleIntent("jadwal 29 desember 2026 jam 11.00 semua platform", jumatMalam);
assert.equal(eksplisit.scheduleAt, "2026-12-29T04:00:00.000Z");
assert.equal(parseScheduleIntent("jadwal siaran tv apa malam ini", jumatMalam), null);
assert.equal(parseScheduleIntent("halo apa kabar", jumatMalam), null);
// Non-admin tidak bisa menjadwalkan job yang sudah disetujui
calls.length = 0;
await bot.handleUpdate(msg(USER, "Jadwal hari selasa jam 11 pagi di 3 platform"));
assert.ok(lastCall("sendMessage").body.text.includes("khusus admin"));
assert.equal((await bot.store.getJob(studioJobId)).status, "disetujui");
// Admin: kalimat persis Alfi -> status jadwal + konfirmasi tree pendek
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "Jadwal hari selasa jam 11 pagi di 3 platform"));
const scheduledJob = await bot.store.getJob(studioJobId);
assert.equal(scheduledJob.status, "jadwal");
assert.deepEqual(scheduledJob.platforms, ["youtube", "tiktok", "threads"]);
assert.ok(scheduledJob.scheduleAt.endsWith("T04:00:00.000Z"), scheduledJob.scheduleAt);
const scheduleText = lastCall("sendMessage").body.text;
assert.ok(scheduleText.includes("Jadwal Studio diterima"), scheduleText);
assert.ok(scheduleText.includes("Selasa"), scheduleText);
assert.ok(scheduleText.includes("pukul 11.00 WIB"), scheduleText);
assert.ok(scheduleText.includes("YouTube + TikTok + Threads"), scheduleText);
assert.ok(scheduleText.includes("menunggu penjadwalan"), scheduleText);
// Sinyal mengekspos job jadwal: ID + scheduleAt + platforms saja
const signal2 = await bot.handleStudioSignal();
assert.equal(signal2.body.counts.jadwal, 1);
assert.equal(signal2.body.jadwal.length, 1);
assert.equal(signal2.body.jadwal[0].id, studioJobId);
assert.equal(signal2.body.jadwal[0].scheduleAt, scheduledJob.scheduleAt);
assert.deepEqual(signal2.body.jadwal[0].platforms, ["youtube", "tiktok", "threads"]);
assert.ok(!JSON.stringify(signal2.body).includes("Lagi Latihan"));
// Perintah kedua: tidak ada lagi job disetujui -> jawaban jujur
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "Jadwal hari rabu jam 11 pagi di 3 platform"));
assert.ok(lastCall("sendMessage").body.text.includes("tidak ada hasil yang menunggu jadwal"));
console.log("lulus 35: perintah jadwal bahasa biasa jalan, non-admin ditolak");

// 36. Pertanyaan fitur dijawab bot sendiri lengkap dengan Studio,
// tidak dilempar ke model AI gratis yang bisa kudet.
assert.equal(parseFeatureIntent("fitur apa saja yg tersedia di aiverse"), true);
assert.equal(parseFeatureIntent("kamu bisa apa saja"), true);
assert.equal(parseFeatureIntent("jelaskan lubang hitam"), false);
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/ai fitur apa saja yg tersedia di aiverse"));
const featureText = lastCall("sendMessage").body.text;
assert.ok(featureText.includes("Mini App katalog") || featureText.includes("/katalog"), featureText);
assert.ok(featureText.includes("<b>Studio</b>"), featureText);
assert.ok(featureText.includes("preview hasil: tombol Setujui/Revisi"), featureText);
assert.ok(featureText.includes("/saldo — saldo token"), featureText);
assert.ok(!calls.some((c) => c.method === "editMessageText"), "pertanyaan fitur tidak boleh lewat AI");
assert.ok(lastAiSystemPrompt.includes("klien beta undangan"), lastAiSystemPrompt);
assert.ok(lastAiSystemPrompt.includes("Mini App katalog"), lastAiSystemPrompt);
assert.ok(lastAiSystemPrompt.includes("Fitur yang belum tersedia: generate gambar"), lastAiSystemPrompt);
console.log("lulus 36: AI tahu fitur Aiverse termasuk Studio");


// 37. Beta klien: admin memberi akses + topup trial, saldo tampil
const CLIENT = 333;
const CLIENT2 = 444;
calls.length = 0;
await bot.handleUpdate(msg(CLIENT, "/studio"));
assert.ok(lastCall("sendMessage").body.text.includes("beta undangan"));
await bot.handleUpdate(msg(ADMIN, `/beta ${CLIENT}`));
assert.ok(calls.some((c) => c.method === "sendMessage" && String(c.body.chat_id) === String(CLIENT)
  && c.body.text.includes("Akses beta")));
await bot.handleUpdate(msg(ADMIN, `/topup ${CLIENT} 1000000`));
calls.length = 0;
await bot.handleUpdate(msg(CLIENT, "/saldo"));
assert.ok(lastCall("sendMessage").body.text.includes("1.000.000 token"), lastCall("sendMessage").body.text);
assert.ok(lastCall("sendMessage").body.text.includes("cukup ±4 video"));
await bot.handleUpdate(msg(CLIENT, "/kode"));
assert.ok(/\b\d{6}\b/.test(lastCall("sendMessage").body.text), lastCall("sendMessage").body.text);
console.log("lulus 37: beta, topup trial, saldo, kode pairing");

// 38. Klien kirim rekaman: hold 250 ribu, diteruskan ke channel Studio,
// job ber-owner + suara cewe; postingan channel tidak membuat job baru
calls.length = 0;
await bot.handleUpdate({
  message: {
    message_id: 9001, chat: { id: CLIENT, type: "private" },
    from: { id: CLIENT, first_name: "Klien" },
    document: {
      file_id: "FILE_KLIEN", file_unique_id: "uniq-klien",
      file_name: "lab-rahasia.mp4", mime_type: "video/mp4", file_size: 290000000,
    },
    caption: "Judul: Lab rahasia\nGame: Project Deadzone\nMisi: cari serum\nSuara: cewe\nCatatan: tegang",
  },
});
const clientJob = (await bot.store.allJobs()).find((j) => String(j.ownerId) === String(CLIENT));
assert.ok(clientJob, "job klien harus tercatat");
assert.equal(clientJob.voice, "cewe");
assert.equal(clientJob.status, "antrean");
assert.equal(clientJob.holdTokens, 250000);
const fwd = calls.find((c) => c.method === "sendDocument" && String(c.body.chat_id) === String(STUDIO_CHANNEL));
assert.ok(fwd, "rekaman klien harus diteruskan ke channel Studio");
assert.ok(fwd.body.caption.includes(`Job: ${clientJob.id}`), fwd.body.caption);
assert.ok(calls.some((c) => c.method === "sendMessage" && String(c.body.chat_id) === String(CLIENT)
  && c.body.text.includes("Token ditahan 250.000")));
const jobsBeforeFwdPost = (await bot.store.allJobs()).length;
await bot.handleUpdate({
  channel_post: {
    message_id: 9002, chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    document: {
      file_id: "FILE_KLIEN", file_unique_id: "uniq-klien",
      file_name: "lab-rahasia.mp4", mime_type: "video/mp4", file_size: 290000000,
    },
    caption: fwd.body.caption,
  },
});
assert.equal((await bot.store.allJobs()).length, jobsBeforeFwdPost, "postingan terusan tidak boleh jadi job baru");
// Job aktif kedua ditolak; antrean klien lain tidak terlihat
calls.length = 0;
await bot.handleUpdate({
  message: {
    message_id: 9003, chat: { id: CLIENT, type: "private" },
    from: { id: CLIENT, first_name: "Klien" },
    document: {
      file_id: "FILE_KLIEN2", file_unique_id: "uniq-klien2",
      file_name: "lain.mp4", mime_type: "video/mp4", file_size: 1000000,
    },
    caption: "Judul: Lain",
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("job aktif"));
await bot.handleUpdate(msg(CLIENT2, "/antrean"));
assert.ok(lastCall("sendMessage").body.text.includes("masih kosong"), "job klien lain tidak boleh terlihat");
console.log("lulus 38: upload klien, hold token, isolasi pemilik");

// 39. Worker mulai (timer) lalu hasil balik: preview ke pemilik,
// orang lain tidak bisa Setujui, pemilik Setujui -> potong 250 ribu
await bot.handleStudioApi({ secret: "studio-secret-test", action: "update", jobId: clientJob.id, status: "dibedah" });
assert.ok((await bot.store.getJob(clientJob.id)).workStartedAt, "timer harus jalan saat dibedah");
calls.length = 0;
await bot.handleUpdate({
  channel_post: {
    message_id: 9004, chat: { id: STUDIO_CHANNEL, type: "channel", title: "Aiverse Studio Storage" },
    video: {
      file_id: "FILE_HASIL_KLIEN", file_unique_id: "uniq-hasil-klien",
      file_name: "short-klien.mp4", mime_type: "video/mp4", file_size: 11000000,
      duration: 40, width: 1080, height: 1920,
    },
    caption: `Hasil: ${clientJob.id}\nJudul Hasil: Serum dari Lab Rahasia!`,
  },
});
assert.equal((await bot.store.getJob(clientJob.id)).status, "preview");
assert.ok(calls.some((c) => c.method === "sendVideo" && String(c.body.chat_id) === String(CLIENT)
  && c.body.video === "FILE_HASIL_KLIEN"), "preview harus ke pemilik job");
await bot.handleUpdate({
  callback_query: {
    id: "cb-klien-asing", from: { id: CLIENT2 }, data: `studio:setujui:${clientJob.id}`,
    message: { chat: { id: CLIENT2, type: "private" } },
  },
});
assert.equal((await bot.store.getJob(clientJob.id)).status, "preview", "orang lain tidak boleh menyetujui");
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-klien-setujui", from: { id: CLIENT }, data: `studio:setujui:${clientJob.id}`,
    message: { chat: { id: CLIENT, type: "private" } },
  },
});
const settled = await bot.store.getJob(clientJob.id);
assert.equal(settled.status, "selesai");
assert.equal(settled.chargedTokens, 250000);
assert.ok(calls.some((c) => c.method === "sendMessage" && String(c.body.chat_id) === String(CLIENT)
  && c.body.text.includes("sisa saldo 750.000 token")));
await bot.handleUpdate(msg(CLIENT, "/riwayat"));
assert.ok(lastCall("sendMessage").body.text.includes("Riwayat Token"));
console.log("lulus 39: preview pemilik, potongan token, sisa saldo");

// 40. Saldo kurang ditolak tanpa hold; job gagal refund penuh
await bot.handleUpdate(msg(ADMIN, `/beta ${CLIENT2}`));
calls.length = 0;
await bot.handleUpdate({
  message: {
    message_id: 9005, chat: { id: CLIENT2, type: "private" },
    from: { id: CLIENT2, first_name: "Klien2" },
    document: {
      file_id: "FILE_MISKIN", file_unique_id: "uniq-miskin",
      file_name: "miskin.mp4", mime_type: "video/mp4", file_size: 1000000,
    },
    caption: "Judul: Miskin",
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("Saldo token kurang"));
await bot.handleUpdate(msg(ADMIN, `/topup ${CLIENT2} 250000`));
await bot.handleUpdate({
  message: {
    message_id: 9006, chat: { id: CLIENT2, type: "private" },
    from: { id: CLIENT2, first_name: "Klien2" },
    document: {
      file_id: "FILE_GAGAL", file_unique_id: "uniq-gagal",
      file_name: "gagal.mp4", mime_type: "video/mp4", file_size: 1000000,
    },
    caption: "Judul: Bakal Gagal",
  },
});
const failJob = (await bot.store.allJobs()).find((j) => String(j.ownerId) === String(CLIENT2));
assert.ok(failJob);
await bot.handleStudioApi({ secret: "studio-secret-test", action: "update", jobId: failJob.id, status: "gagal" });
calls.length = 0;
await bot.handleUpdate(msg(CLIENT2, "/saldo"));
assert.ok(lastCall("sendMessage").body.text.includes("250.000 token"), "hold job gagal harus kembali penuh");
console.log("lulus 40: saldo kurang ditolak, gagal refund penuh");

// 41. Revisi klien: catatan teks bebas tersimpan ke job
await bot.handleUpdate({
  message: {
    message_id: 9007, chat: { id: CLIENT, type: "private" },
    from: { id: CLIENT, first_name: "Klien" },
    document: {
      file_id: "FILE_REVISI_KLIEN", file_unique_id: "uniq-revisi-klien",
      file_name: "revisi.mp4", mime_type: "video/mp4", file_size: 1000000,
    },
    caption: "Judul: Minta Revisi\nSuara: cowo",
  },
});
const revJob = (await bot.store.allJobs())
  .find((j) => String(j.ownerId) === String(CLIENT) && j.status === "antrean");
assert.ok(revJob);
await bot.handleStudioApi({
  secret: "studio-secret-test", action: "update", jobId: revJob.id,
  status: "preview", resultFileId: "FILE_PREVIEW_REVISI", resultTitle: "Minta Revisi",
});
await bot.handleUpdate({
  callback_query: {
    id: "cb-klien-revisi", from: { id: CLIENT }, data: `studio:revisi:${revJob.id}`,
    message: { chat: { id: CLIENT, type: "private" } },
  },
});
assert.equal((await bot.store.getJob(revJob.id)).status, "revisi");
await bot.handleUpdate(msg(CLIENT, "subtitle bagian akhir kurang besar"));
assert.equal((await bot.store.getJob(revJob.id)).revisionNote, "subtitle bagian akhir kurang besar");
console.log("lulus 41: revisi dan catatan klien tersimpan");

// 42. Panel admin klien + ban
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/klien"));
assert.ok(lastCall("sendMessage").body.text.includes(String(CLIENT)));
await bot.handleUpdate(msg(ADMIN, `/ban ${CLIENT2}`));
calls.length = 0;
await bot.handleUpdate(msg(CLIENT2, "/studio"));
assert.ok(lastCall("sendMessage").body.text.includes("beta undangan"));
await bot.handleUpdate(msg(ADMIN, `/unban ${CLIENT2}`));
console.log("lulus 42: panel klien dan ban jalan");


// 43. Trial admin sendiri: mode klien, token trial sekali, upload
// rekaman masuk job klien ber-owner admin, bukan katalog
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/trial"));
assert.ok(lastCall("sendMessage").body.text.includes("Token trial +1.000.000"));
await bot.handleUpdate(msg(ADMIN, "/trial"));
assert.ok(lastCall("sendMessage").body.text.includes("sudah pernah dipakai"));
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "/studio"));
assert.ok(lastCall("sendMessage").body.text.includes("Saldo:"), "menu klien harus tampil di mode klien");
await bot.handleUpdate({
  message: {
    message_id: 9101, chat: { id: ADMIN, type: "private" },
    from: { id: ADMIN, first_name: "Alfi" },
    document: {
      file_id: "FILE_TRIAL_ADMIN", file_unique_id: "uniq-trial-admin",
      file_name: "trial.mp4", mime_type: "video/mp4", file_size: 1000000,
    },
    caption: "Judul: Trial Sendiri\nGame: Project Deadzone\nSuara: cowo",
  },
});
const trialJob = (await bot.store.allJobs())
  .find((j) => String(j.ownerId) === String(ADMIN) && j.title === "Trial Sendiri");
assert.ok(trialJob, "upload mode klien harus jadi job klien");
assert.equal(trialJob.holdTokens, 250000);
// /modeklien off setara mematikan flag ini (pesan admin di tes sudah
// kena rate limit 20/menit, jadi flag dimatikan langsung di store)
const adminUser = await bot.store.getUser(ADMIN);
adminUser.clientMode = false;
await bot.store.putUser(adminUser);
calls.length = 0;
await bot.handleUpdate({
  callback_query: {
    id: "cb-antrean-admin", from: { id: ADMIN }, data: "studio:antrean",
    message: { chat: { id: ADMIN, type: "private" } },
  },
});
assert.ok(lastCall("sendMessage").body.text.includes("Antrean Studio"), "mode klien mati kembali admin");
console.log("lulus 43: trial admin sendiri lewat mode klien");


// 44. Mini App tab Studio: saldo, job sendiri, riwayat; tanpa fileId
const clientInit = makeInitData({ id: CLIENT, first_name: "Klien" });
const studioRes = await bot.handleCatalog({ initData: clientInit, action: "studio" });
assert.equal(studioRes.status, 200);
assert.equal(studioRes.body.beta, true);
assert.equal(studioRes.body.balance, 500000);
assert.equal(studioRes.body.videosLeft, 2);
assert.ok(studioRes.body.jobs.length >= 2);
assert.ok(studioRes.body.jobs.every((j) => j.mine), "Mini App klien hanya job sendiri");
assert.ok(studioRes.body.ledger.length >= 1);
assert.ok(!JSON.stringify(studioRes.body).includes("FILE_"), "Mini App Studio tidak boleh membocorkan fileId");
assert.ok(MINIAPP_HTML.includes("tab-studio") && MINIAPP_HTML.includes("Saldo Token Studio"));
console.log("lulus 44: Mini App tab Studio jalan dan aman");


// 45. Script Mini App harus valid sebagai JS browser (bukan cuma
// lolos node --check file servernya): newline mentah di string
// template pernah membuat seluruh halaman macet di "Memuat katalog"
const scriptStart = MINIAPP_HTML.lastIndexOf("<script>") + "<script>".length;
const scriptEnd = MINIAPP_HTML.lastIndexOf("</script>");
new Function(MINIAPP_HTML.slice(scriptStart, scriptEnd));
console.log("lulus 45: script Mini App valid");


// 46. Downloader: validasi URL allowlist YouTube/TikTok saja
assert.equal(parseMediaUrl("https://youtube.com/shorts/_OjU0JRFXLE").platform, "youtube");
assert.equal(parseMediaUrl("https://youtu.be/_OjU0JRFXLE").videoId, "_OjU0JRFXLE");
assert.equal(parseMediaUrl("https://www.tiktok.com/@vyoker.mp4/video/7723058631972818196").videoId,
  "7723058631972818196");
assert.equal(parseMediaUrl("https://vm.tiktok.com/ZMabc123/").platform, "tiktok");
assert.equal(parseMediaUrl("https://instagram.com/reel/abc"), null);
assert.equal(parseMediaUrl("https://evil.example.com/watch?v=abc"), null);
assert.equal(parseMediaUrl("file:///etc/passwd"), null);
console.log("lulus 46: allowlist URL downloader");

// 47. Normalisasi probe yt-dlp: format, ukuran, watermark dibuang
const probeInfo = {
  id: "vid123", title: "Video Tes", uploader: "Vyoker", duration: 45,
  thumbnail: "https://img.example/thumb.jpg",
  formats: [
    { format_id: "a1", vcodec: "none", acodec: "mp4a", ext: "m4a", filesize: 700000 },
    { format_id: "v720", vcodec: "avc1.64001f", acodec: "none", ext: "mp4", width: 720, height: 1280, filesize: 3500000 },
    { format_id: "v1080", vcodec: "avc1.640028", acodec: "none", ext: "mp4", width: 1080, height: 1920, filesize: 9000000 },
    { format_id: "wm", vcodec: "avc1", acodec: "aac", ext: "mp4", width: 576, height: 1024, format_note: "watermarked", filesize: 1000000 },
  ],
};
const normalized = normalizeProbe(probeInfo, "youtube");
assert.equal(normalized.title, "Video Tes");
const f720 = normalized.formats.video.find((f) => f.id === "720p");
assert.equal(f720.size, 4200000);
assert.ok(normalized.formats.audio.find((f) => f.id === "mp3").available);
console.log("lulus 47: normalisasi probe downloader");

// 48. Alur Downloader penuh: probe admin -> worker -> download ->
// chunk -> finalize terkirim + cache; non-admin ditolak
const dlAdminInit = makeInitData({ id: ADMIN, first_name: "Alfi" });
const dlUserInit = makeInitData({ id: USER, first_name: "Pengguna" });
const dl_denied = await bot.handleDownload({ initData: dlUserInit, action: "probe", url: "https://youtu.be/vid123456" });
assert.equal(dl_denied.status, 403);
const dl_probeRes = await bot.handleDownload({ initData: dlAdminInit, action: "probe", url: "https://youtube.com/shorts/vid123456" });
assert.equal(dl_probeRes.status, 200);
const probeJobId = dl_probeRes.body.job.id;
const dl_wrongSecret = await bot.handleDownloadWorker({ secret: "salah", action: "list" });
assert.equal(dl_wrongSecret.status, 401);
const dl_listRes = await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "list" });
assert.ok(dl_listRes.body.jobs.some((j) => j.id === probeJobId));
await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "claim", jobId: probeJobId });
const dl_probeDone = await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "probe-done", jobId: probeJobId, probe: probeInfo,
});
assert.equal(dl_probeDone.body.job.status, "siap");
const dl_dlRes = await bot.handleDownload({
  initData: dlAdminInit, action: "download", jobId: probeJobId, mode: "video", formatId: "720p",
});
assert.equal(dl_dlRes.status, 200);
const dlJobId = dl_dlRes.body.job.id;
await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "claim", jobId: dlJobId });
const dl_payload = Buffer.from("isi-video-tes-".repeat(1000));
await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "chunk", jobId: dlJobId,
  chunkIndex: 0, chunkTotal: 1, chunkData: dl_payload.toString("base64"),
});
calls.length = 0;
const dl_finRes = await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "finalize", jobId: dlJobId,
  chunkTotal: 1, fileName: "Video Tes [MP4 720p].mp4", fileSize: dl_payload.length,
});
assert.equal(dl_finRes.body.job.status, "selesai");
assert.ok(lastCall("sendVideo"), "hasil harus terkirim sebagai video");
// Unduhan kedua format sama: instan dari cache file_id
calls.length = 0;
const dl_dlRes2 = await bot.handleDownload({
  initData: dlAdminInit, action: "download", jobId: probeJobId, mode: "video", formatId: "720p",
});
assert.equal(dl_dlRes2.body.job.status, "selesai");
assert.equal(lastCall("sendVideo").body.video, "FILE_DL_HASIL");
assert.ok(MINIAPP_HTML.includes("tab-downloader") && MINIAPP_HTML.includes("Unduh media dari link"));
console.log("lulus 48: alur downloader + cache file_id");

// 48b. Job yatim: worker mati di tengah jalan (status aktif, updatedAt
// tua) harus muncul lagi di list dan bisa di-claim ulang; sesudah
// heartbeat job aktif segar tidak boleh diambil ulang.
const dl_orphanRes = await bot.handleDownload({
  initData: dlAdminInit, action: "probe", url: "https://youtube.com/shorts/vid987654",
});
assert.equal(dl_orphanRes.status, 200);
const orphanJobId = dl_orphanRes.body.job.id;
await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "claim", jobId: orphanJobId });
const orphanRaw = JSON.parse(redisData.get("aiverse:dl:jobs").get(orphanJobId));
orphanRaw.updatedAt = new Date(Date.now() - 5 * 60 * 1000).toISOString();
redisData.get("aiverse:dl:jobs").set(orphanJobId, JSON.stringify(orphanRaw));
const dl_orphanList = await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "list" });
assert.ok(dl_orphanList.body.jobs.some((j) => j.id === orphanJobId),
  "job yatim harus muncul lagi di list worker");
const dl_reclaim = await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "claim", jobId: orphanJobId,
});
assert.equal(dl_reclaim.status, 200);
assert.equal(dl_reclaim.body.job.status, "probe");
const dl_hb = await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "heartbeat", jobId: orphanJobId,
});
assert.equal(dl_hb.status, 200);
const dl_freshList = await bot.handleDownloadWorker({ secret: "rahasia-worker-dl-tes", action: "list" });
assert.ok(!dl_freshList.body.jobs.some((j) => j.id === orphanJobId),
  "job aktif segar tidak boleh muncul di list");
const dl_doubleClaim = await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "claim", jobId: orphanJobId,
});
assert.equal(dl_doubleClaim.status, 409);
await bot.handleDownloadWorker({
  secret: "rahasia-worker-dl-tes", action: "update", jobId: orphanJobId,
  status: "gagal", error: "tes selesai",
});
console.log("lulus 48b: job downloader yatim diambil ulang + heartbeat");

// 49. Mode Modder: APK admin masuk antrean, worker claim + prepare +
// chunk, laporan balik bertombol opsi, opsi butuh detail, selesai
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "", {
  document: { file_id: "FILE_APK_MODDER", file_unique_id: "uniq-apk-modder",
    file_name: "game-tes.apk", mime_type: "application/vnd.android.package-archive",
    file_size: 5 * 1024 * 1024 },
  caption: "cek engine dan izinnya",
}));
assert.ok(lastCall("sendMessage").body.text.includes("APK masuk antrean Modder"));
const modSignal = await bot.handleModderSignal();
assert.equal(modSignal.body.antrean.length, 1);
const modJobId = modSignal.body.antrean[0].id;
const modWrong = await bot.handleModderWorker({ secret: "salah", action: "list" });
assert.equal(modWrong.status, 401);
const modList = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "list" });
assert.equal(modList.body.jobs[0].id, modJobId);
assert.ok(!JSON.stringify(modList.body).includes("FILE_APK_MODDER"), "worker list tidak boleh membocorkan fileId");
await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "claim", jobId: modJobId });
const modPrep = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "prepare", jobId: modJobId });
assert.equal(modPrep.body.total, 1);
assert.ok(modPrep.body.sha256);
const modChunk = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "chunk-get", jobId: modJobId, chunkIndex: 0 });
assert.equal(Buffer.from(modChunk.body.data, "base64").toString(), "JPEG-POSTER");
calls.length = 0;
const modReport = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "report", jobId: modJobId,
  report: "Engine Unity, 12 izin, server api.example.com" });
assert.equal(modReport.body.job.status, "laporan");
const modMsg = lastCall("sendMessage").body;
assert.ok(modMsg.text.includes("Hasil bedah Modder"));
assert.ok(JSON.stringify(modMsg.reply_markup).includes(`modder:aset:${modJobId}`));
assert.ok(JSON.stringify(modMsg.reply_markup).includes(`modder:selesai:${modJobId}`));
// Opsi butuh detail: tombol string lalu teks bebas jadi detail job
await bot.handleUpdate({ callback_query: { id: "cb1", from: { id: ADMIN },
  message: { chat: { id: ADMIN, type: "private" } }, data: `modder:string:${modJobId}` } });
await bot.handleUpdate(msg(ADMIN, "cari URL server login"));
const modList2 = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes", action: "list" });
assert.equal(modList2.body.jobs[0].task, "string");
assert.equal(modList2.body.jobs[0].detail, "cari URL server login");
// APK terlalu besar ditolak dengan penjelasan
calls.length = 0;
await bot.handleUpdate(msg(ADMIN, "", {
  document: { file_id: "FILE_APK_BESAR", file_unique_id: "uniq-apk-besar",
    file_name: "besar.apk", file_size: 30 * 1024 * 1024 },
}));
assert.ok(lastCall("sendMessage").body.text.includes("20 MB"));
assert.equal((await bot.handleModderSignal()).body.antrean.length, 1);
// Selesai menutup job
await bot.handleUpdate({ callback_query: { id: "cb2", from: { id: ADMIN },
  message: { chat: { id: ADMIN, type: "private" } }, data: `modder:selesai:${modJobId}` } });
assert.equal((await bot.handleModderSignal()).body.counts.selesai, 1);
console.log("lulus 49: Mode Modder APK antrean, laporan opsi, detail, selesai");

// 50. APK di channel Studio Storage masuk Modder, bukan konten;
// job Studio yang terlanjur berisi APK bisa diselamatkan worker
calls.length = 0;
await bot.handleUpdate({ channel_post: {
  message_id: 777, chat: { id: STUDIO_CHANNEL, type: "channel" },
  document: { file_id: "FILE_APK_CHANNEL", file_unique_id: "uniq-apk-channel",
    file_name: "dari-channel.apk", file_size: 4 * 1024 * 1024 },
  caption: "bedah dari channel",
} });
let modSignal2 = await bot.handleModderSignal();
assert.equal(modSignal2.body.antrean.length, 1);
assert.ok(lastCall("sendMessage").body.text.includes("dari-channel.apk"));
await bot.handleUpdate({ callback_query: { id: "cb3", from: { id: ADMIN },
  message: { chat: { id: ADMIN, type: "private" } },
  data: `modder:selesai:${modSignal2.body.antrean[0].id}` } });
// Job Studio lama berisi APK diselamatkan jadi job Modder
await bot.store.putJob({ id: "job-aaaaaaaaaa", title: "salah.apk", fileId: "FILE_APK_SALAH",
  fileName: "salah.apk", size: 3 * 1024 * 1024, status: "antrean",
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
const rescue = await bot.handleModderWorker({ secret: "rahasia-worker-dl-tes",
  action: "rescue-studio", jobId: "job-aaaaaaaaaa" });
assert.equal(rescue.body.ok, true);
assert.equal(rescue.body.job.fileName, "salah.apk");
assert.equal((await bot.store.getJob("job-aaaaaaaaaa")).status, "selesai");
assert.equal((await bot.handleModderSignal()).body.antrean.length, 1);
console.log("lulus 50: APK channel Studio ke Modder + rescue job salah tempat");

// 51. Trigger topup Vplaystore: order tersimpan, admin dinotifikasi
// Telegram, bonus promo dihitung server, kode sama tidak dobel.
calls.length = 0;
const topup1 = await bot.handleVplayTopup({ amount: 5000, code: "VP-UX7AK6", promo: true }, "1.2.3.4");
assert.equal(topup1.status, 200);
assert.equal(topup1.body.bonus, 1250);
assert.equal(topup1.body.total, 6250);
assert.equal(topup1.body.notified, 1);
assert.ok(lastCall("sendMessage").body.text.includes("VP-UX7AK6"));
assert.ok(lastCall("sendMessage").body.text.includes("Rp6.250"));
const topupDup = await bot.handleVplayTopup({ amount: 5000, code: "VP-UX7AK6", promo: true }, "1.2.3.4");
assert.equal(topupDup.body.duplicate, true);
assert.equal((await bot.handleVplayTopup({ amount: 7000, code: "VP-ABC123" }, "1.2.3.4")).status, 400);
assert.equal((await bot.handleVplayTopup({ amount: 3000, code: "salah" }, "1.2.3.4")).status, 400);
const topupNoPromo = await bot.handleVplayTopup({ amount: 10000, code: "VP-ZZZ999", promo: false }, "5.6.7.8");
assert.equal(topupNoPromo.body.total, 10000);
console.log("lulus 51: trigger topup Vplaystore + notifikasi admin + dedupe kode");

// 52. Keputusan topup: tombol Setujui, balasan "oke acc", status order.
calls.length = 0;
await bot.handleVplayTopup({ amount: 3000, code: "VP-TEST52", promo: true }, "9.9.9.9");
const notif = lastCall("sendMessage");
assert.ok(notif.body.reply_markup.inline_keyboard[0][0].callback_data === "vplay:acc:VP-TEST52");
assert.equal((await bot.handleVplayTopupStatus("VP-TEST52")).body.status, "menunggu-verifikasi");
await bot.handleUpdate({ callback_query: { id: "cb-vplay", from: { id: ADMIN },
  message: { chat: { id: ADMIN, type: "private" } }, data: "vplay:acc:VP-TEST52" } });
assert.ok(lastCall("sendMessage").body.text.includes("disetujui"));
assert.equal((await bot.handleVplayTopupStatus("VP-TEST52")).body.status, "disetujui");
assert.equal((await bot.handleVplayTopupStatus("VP-TEST52")).body.total, 3750);
// Balasan teks "oke acc" mengutip notifikasi tidak jatuh ke AI.
await bot.handleVplayTopup({ amount: 5000, code: "VP-TEST53", promo: false }, "9.9.9.9");
calls.length = 0;
await bot.handleUpdate({ message: { message_id: 900, chat: { id: ADMIN, type: "private" },
  from: { id: ADMIN }, text: "Oke acc",
  reply_to_message: { text: "Topup Vplaystore masuk Kode: VP-TEST53" } } });
assert.ok(lastCall("sendMessage").body.text.includes("disetujui"));
assert.equal((await bot.handleVplayTopupStatus("VP-TEST53")).body.status, "disetujui");
console.log("lulus 52: tombol Setujui + balasan oke acc + status topup");

console.log("\nSemua tes Aiverse v0.6.9 lulus.");
