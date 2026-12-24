// Halaman Mini App katalog Aiverse v0.2.0 — satu file HTML mandiri,
// dilayani api/app.js. Data katalog diambil dari /api/catalog dengan
// initData Telegram yang divalidasi di server.
import { VERSION } from "./aiverse.js";

export const MINIAPP_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Aiverse — Katalog Gudang</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
    background: linear-gradient(160deg, #0b1026, #171038 55%, #2a0f2e);
    color: #fff; min-height: 100vh; padding: 16px 14px 28px;
  }
  .wrap { max-width: 560px; margin: 0 auto; }
  header { display: flex; align-items: center; gap: 11px; }
  .logo {
    width: 46px; height: 46px; border-radius: 50%; flex: none;
    background: conic-gradient(from 210deg, #2f7bff, #8b3dff, #ff3355, #2f7bff);
    display: grid; place-items: center; font-weight: 900; font-size: 21px;
    box-shadow: 0 0 22px rgba(139,61,255,.65);
  }
  h1 { font-size: 21px; letter-spacing: .2px; }
  .sub { font-size: 12px; opacity: .72; }
  .ver { margin-left: auto; font-size: 11px; border: 1px solid rgba(255,255,255,.25);
    border-radius: 999px; padding: 5px 9px; }
  #q {
    width: 100%; margin: 15px 0 11px; border: 1px solid rgba(255,255,255,.2);
    background: rgba(255,255,255,.1); color: #fff; border-radius: 13px;
    padding: 12px 13px; font-size: 15px; outline: none;
  }
  #q::placeholder { color: rgba(255,255,255,.55); }
  #chips { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 5px; scrollbar-width: none; }
  #chips::-webkit-scrollbar { display: none; }
  .chip {
    border: 1px solid rgba(255,255,255,.22); background: rgba(255,255,255,.08);
    color: #fff; border-radius: 999px; padding: 7px 13px; font-size: 13px;
    white-space: nowrap; cursor: pointer; font-family: inherit;
  }
  .chip.on { background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
    border-color: transparent; font-weight: 700; }
  .headrow { display: flex; justify-content: space-between; align-items: center; margin: 13px 1px 9px; }
  .headrow b { font-size: 15px; }
  .headrow span { font-size: 12px; opacity: .7; }
  #grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .card { border: 0; text-align: left; color: #fff; border-radius: 14px; padding: 0;
    overflow: hidden; background: rgba(255,255,255,.07); width: 100%; cursor: pointer;
    font-family: inherit; }
  .card:active { transform: scale(.98); }
  .poster { height: 118px; display: flex; align-items: flex-end; padding: 10px;
    font-weight: 800; font-size: 20px; line-height: 1.05;
    text-shadow: 0 2px 10px rgba(0,0,0,.55); background-size: cover; background-position: center; }
  .meta { padding: 9px 10px 11px; }
  .meta b { display: block; font-size: 13px; line-height: 1.25; min-height: 32px;
    overflow: hidden; }
  .meta span { font-size: 11px; opacity: .72; }
  .state { text-align: center; padding: 38px 16px; opacity: .9; font-size: 14px; line-height: 1.55; }
  .state button { margin-top: 14px; }
  .btn {
    width: 100%; border: 0; border-radius: 12px; padding: 13px; color: #fff;
    font-weight: 800; font-size: 15px; cursor: pointer; font-family: inherit;
    background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
  }
  .btn:disabled { opacity: .55; }
  .btn.ghost { background: rgba(255,255,255,.12); border: 1px solid rgba(255,255,255,.25); }
  #sheet {
    position: fixed; inset: 0; background: rgba(4,6,18,.72); display: none;
    align-items: flex-end; z-index: 10;
  }
  #sheet.open { display: flex; }
  .sheetbox {
    width: 100%; max-width: 560px; margin: 0 auto; background: #191238;
    border-radius: 20px 20px 0 0; padding: 18px 16px calc(18px + env(safe-area-inset-bottom));
  }
  .sheetbox h2 { font-size: 17px; line-height: 1.3; margin-bottom: 6px; }
  .sheetbox .info { font-size: 13px; opacity: .75; margin-bottom: 15px; line-height: 1.6; }
  .sheetbox .btn { margin-top: 9px; }
  .toast {
    position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%);
    background: rgba(10,12,30,.95); border: 1px solid rgba(255,255,255,.25);
    border-radius: 999px; padding: 10px 16px; font-size: 13px; display: none; z-index: 20;
    max-width: 92vw; text-align: center;
  }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="logo">A</div>
    <div>
      <h1>Aiverse</h1>
      <div class="sub">Katalog Gudang • Mini App</div>
    </div>
    <div class="ver">v${VERSION}</div>
  </header>
  <input id="q" type="search" placeholder="Cari judul, kualitas, kategori..." autocomplete="off">
  <div id="chips"></div>
  <div class="headrow"><b id="head">Terbaru</b><span id="count"></span></div>
  <div id="grid"></div>
  <div id="state" class="state">Memuat katalog...</div>
</div>
<div id="sheet"><div class="sheetbox" id="sheetbox"></div></div>
<div class="toast" id="toast"></div>
<script>
(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { tg.ready(); tg.expand(); }
  var CATS = ["Semua", "Film", "Anime", "Musik", "Dokumen", "APK"];
  var GRAD = {
    Film: "linear-gradient(145deg,#571b8f,#ff3355)",
    Anime: "linear-gradient(145deg,#7b1e5a,#ff7a18)",
    Musik: "linear-gradient(145deg,#0c6b4f,#38d39f)",
    Dokumen: "linear-gradient(145deg,#334155,#94a3b8)",
    APK: "linear-gradient(145deg,#155e75,#2f7bff)"
  };
  var files = [], cat = "Semua", query = "", selected = null;
  var el = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function toast(text) {
    var t = el("toast"); t.textContent = text; t.style.display = "block";
    setTimeout(function () { t.style.display = "none"; }, 3200);
  }
  function api(payload) {
    payload.initData = tg ? tg.initData : "";
    return fetch("/api/catalog", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) throw new Error(data.error || ("Error " + res.status));
        return data;
      });
    });
  }
  function initials(title) {
    var words = String(title || "?").trim().split(/\\s+/).filter(Boolean);
    return esc((words[0] || "?").slice(0, 10).toUpperCase());
  }
  function renderChips() {
    el("chips").innerHTML = CATS.map(function (c) {
      return '<button class="chip' + (cat === c ? " on" : "") + '" data-cat="' + esc(c) + '">' + esc(c) + "</button>";
    }).join("");
    Array.prototype.forEach.call(el("chips").children, function (b) {
      b.onclick = function () { cat = b.getAttribute("data-cat"); render(); };
    });
  }
  function filtered() {
    var q = query.toLowerCase();
    return files.filter(function (f) {
      if (cat !== "Semua" && f.category !== cat) return false;
      if (!q) return true;
      return (f.title + " " + f.category + " " + (f.quality || "")).toLowerCase().indexOf(q) !== -1;
    });
  }
  function render() {
    renderChips();
    var list = filtered();
    el("head").textContent = cat === "Semua" ? "Terbaru" : cat;
    el("count").textContent = list.length + " file";
    el("grid").innerHTML = list.map(function (f) {
      var poster = f.poster
        ? '<div class="poster" style="background-image:url(&quot;' + esc(f.poster) + '&quot;)"></div>'
        : '<div class="poster" style="background:' + (GRAD[f.category] || GRAD.Film) + '">' + initials(f.title) + "</div>";
      var meta = [f.quality ? f.quality + "p" : null, f.sizeText, f.durationText]
        .filter(Boolean).join(" • ");
      return '<button class="card" data-id="' + esc(f.id) + '">' + poster +
        '<div class="meta"><b>' + esc(f.title) + "</b><span>" + esc(meta) + "</span></div></button>";
    }).join("");
    Array.prototype.forEach.call(el("grid").children, function (b) {
      b.onclick = function () { openSheet(b.getAttribute("data-id")); };
    });
    if (!list.length) {
      el("state").style.display = "block";
      el("state").innerHTML = "Tidak ketemu di gudang." +
        (query ? '<br><button class="btn" id="req" style="max-width:320px">Request file &quot;' + esc(query) + '&quot;</button>' : "");
      var req = el("req");
      if (req) req.onclick = requestFile;
    } else {
      el("state").style.display = "none";
    }
  }
  function openSheet(id) {
    selected = null;
    for (var i = 0; i < files.length; i++) if (files[i].id === id) selected = files[i];
    if (!selected) return;
    var f = selected;
    var info = [f.category, f.quality ? "Kualitas " + f.quality + "p" : null,
      "Ukuran " + f.sizeText, f.durationText ? "Durasi " + f.durationText : null]
      .filter(Boolean).join("<br>");
    el("sheetbox").innerHTML = "<h2>" + esc(f.title) + '</h2><div class="info">' + info + "</div>" +
      '<button class="btn" id="send">Kirim ke chat saya</button>' +
      '<button class="btn ghost" id="close">Tutup</button>';
    el("sheet").className = "open";
    el("close").onclick = closeSheet;
    el("send").onclick = sendFile;
  }
  function closeSheet() { el("sheet").className = ""; }
  el("sheet").onclick = function (e) { if (e.target === el("sheet")) closeSheet(); };
  function sendFile() {
    if (!selected) return;
    var btn = el("send");
    btn.disabled = true; btn.textContent = "Mengirim...";
    api({ action: "send", fileId: selected.id }).then(function () {
      toast("File terkirim ke chat kamu");
      closeSheet();
      setTimeout(function () { if (tg) tg.close(); }, 700);
    }).catch(function (err) {
      btn.disabled = false; btn.textContent = "Kirim ke chat saya";
      toast(err.message);
    });
  }
  function requestFile() {
    var btn = el("req");
    if (btn) { btn.disabled = true; btn.textContent = "Mengirim request..."; }
    api({ action: "request", title: query }).then(function () {
      toast("Request diteruskan ke admin");
      if (btn) btn.textContent = "Request terkirim";
    }).catch(function (err) {
      toast(err.message);
      if (btn) { btn.disabled = false; btn.textContent = "Request file"; }
    });
  }
  function load() {
    el("state").style.display = "block";
    el("state").textContent = "Memuat katalog...";
    if (!tg || !tg.initData) {
      el("state").innerHTML = "Katalog ini dibuka dari dalam Telegram ya.<br>" +
        "Chat bot Aiverse lalu ketuk tombol Buka Katalog.";
      return;
    }
    api({ action: "list" }).then(function (data) {
      files = data.files || [];
      render();
    }).catch(function (err) {
      el("state").style.display = "block";
      el("state").innerHTML = esc(err.message) +
        '<br><button class="btn" id="retry" style="max-width:260px">Coba lagi</button>';
      el("retry").onclick = load;
    });
  }
  el("q").addEventListener("input", function (e) { query = e.target.value.trim(); render(); });
  renderChips();
  load();
})();
</script>
</body>
</html>`;
