// Halaman Mini App Aiverse v0.6.3 (Katalog, Studio, Downloader) — satu file HTML mandiri,
// dilayani api/app.js. Data katalog diambil dari /api/catalog dengan
// initData Telegram yang divalidasi di server. Header memakai PP bot
// asli dari /api/avatar (fallback logo gradasi), background aurora
// beranimasi ringan (transform/opacity saja, hormat reduced-motion).
import { VERSION } from "./aiverse.js";

export const MINIAPP_HTML = `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Aiverse — Katalog, Studio, Downloader</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, "Segoe UI", Roboto, sans-serif;
    background: #0a0e24; color: #fff; min-height: 100vh;
    padding: 16px 14px 28px; overflow-x: hidden;
  }
  /* ---------- background aurora + bintang ---------- */
  .bg { position: fixed; inset: 0; z-index: -1; overflow: hidden;
    background: linear-gradient(165deg, #0b1026, #171038 55%, #2a0f2e); }
  .blob { position: absolute; border-radius: 50%; filter: blur(46px);
    opacity: .55; will-change: transform; }
  .blob.b1 { width: 300px; height: 300px; left: -90px; top: -70px;
    background: radial-gradient(circle at 35% 35%, #2f7bff, transparent 68%);
    animation: drift1 17s ease-in-out infinite alternate; }
  .blob.b2 { width: 340px; height: 340px; right: -120px; top: 16%;
    background: radial-gradient(circle at 40% 40%, #8b3dff, transparent 68%);
    animation: drift2 21s ease-in-out infinite alternate; }
  .blob.b3 { width: 280px; height: 280px; left: 12%; bottom: -110px;
    background: radial-gradient(circle at 40% 40%, #ff3355, transparent 68%);
    opacity: .42; animation: drift3 19s ease-in-out infinite alternate; }
  @keyframes drift1 { from { transform: translate(0,0) scale(1); }
    to { transform: translate(70px, 90px) scale(1.16); } }
  @keyframes drift2 { from { transform: translate(0,0) scale(1.1); }
    to { transform: translate(-80px, 120px) scale(.94); } }
  @keyframes drift3 { from { transform: translate(0,0) scale(.95); }
    to { transform: translate(90px, -80px) scale(1.14); } }
  .star { position: absolute; border-radius: 50%; background: #fff;
    opacity: .25; animation: twinkle 3.4s ease-in-out infinite; }
  @keyframes twinkle { 0%, 100% { opacity: .14; transform: scale(.8); }
    50% { opacity: .85; transform: scale(1.25); } }
  .wrap { max-width: 560px; margin: 0 auto; position: relative; }
  /* ---------- hero header kaca + PP bot ---------- */
  .hero { position: relative; overflow: hidden; border-radius: 20px;
    padding: 16px; display: flex; align-items: center; gap: 13px;
    background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.16);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    box-shadow: 0 14px 38px rgba(0,0,0,.38);
    animation: rise .55s ease both; }
  .hero .glow { position: absolute; right: -34px; top: -44px; width: 170px;
    height: 170px; object-fit: cover; border-radius: 50%;
    filter: blur(38px); opacity: .5; pointer-events: none; }
  .avatar-ring { position: relative; flex: none; width: 62px; height: 62px;
    border-radius: 50%; padding: 3px;
    background: conic-gradient(from 210deg, #2f7bff, #8b3dff, #ff3355, #2f7bff);
    animation: spinring 9s linear infinite;
    box-shadow: 0 0 26px rgba(139,61,255,.65); }
  @keyframes spinring { to { transform: rotate(360deg); } }
  .avatar-in { position: relative; width: 100%; height: 100%; border-radius: 50%; overflow: hidden;
    background: linear-gradient(145deg, #1c2a6e, #4c1d95);
    display: grid; place-items: center; font-weight: 900; font-size: 24px;
    animation: spinring 9s linear infinite reverse; }
  .avatar-in img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .hero .titles { position: relative; flex: 1; min-width: 0; }
  h1 { font-size: 22px; letter-spacing: .2px; }
  .sub { font-size: 12px; opacity: .75; margin-top: 1px; }
  .stats { display: inline-block; margin-top: 7px; font-size: 11px;
    border: 1px solid rgba(255,255,255,.22); background: rgba(255,255,255,.09);
    border-radius: 999px; padding: 4px 9px; }
  .ver { position: relative; align-self: flex-start; font-size: 11px;
    border: 1px solid rgba(255,255,255,.25); border-radius: 999px; padding: 5px 9px;
    background: rgba(255,255,255,.07); }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); }
    to { opacity: 1; transform: translateY(0); } }
  /* ---------- toolbar sticky kaca ---------- */
  .toolbar { position: sticky; top: 10px; z-index: 5; margin-top: 14px;
    border-radius: 18px; padding: 11px;
    background: rgba(18,16,48,.55); border: 1px solid rgba(255,255,255,.14);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
    box-shadow: 0 12px 30px rgba(0,0,0,.32);
    animation: rise .55s .08s ease both; }
  #q { width: 100%; border: 1px solid rgba(255,255,255,.2);
    background: rgba(255,255,255,.1); color: #fff; border-radius: 13px;
    padding: 12px 13px; font-size: 15px; outline: none;
    transition: border-color .25s, background .25s; }
  #q:focus { border-color: rgba(139,61,255,.85); background: rgba(255,255,255,.14); }
  #q::placeholder { color: rgba(255,255,255,.55); }
  #chips { display: flex; gap: 7px; overflow-x: auto; padding: 10px 1px 2px;
    scrollbar-width: none; }
  #chips::-webkit-scrollbar { display: none; }
  .chip { border: 1px solid rgba(255,255,255,.22); background: rgba(255,255,255,.08);
    color: #fff; border-radius: 999px; padding: 7px 13px; font-size: 13px;
    white-space: nowrap; cursor: pointer; font-family: inherit;
    transition: transform .2s, background .25s, border-color .25s; }
  .chip:active { transform: scale(.94); }
  .chip.on { background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
    border-color: transparent; font-weight: 700;
    box-shadow: 0 6px 18px rgba(139,61,255,.45); }
  .headrow { display: flex; justify-content: space-between; align-items: center;
    margin: 15px 2px 10px; }
  .headrow b { font-size: 15px; }
  .headrow span { font-size: 12px; opacity: .7; }
  /* ---------- grid kartu kaca ---------- */
  #grid { display: grid; grid-template-columns: 1fr 1fr; gap: 11px; }
  .card { border: 1px solid rgba(255,255,255,.13); text-align: left; color: #fff;
    border-radius: 16px; padding: 0; overflow: hidden; width: 100%;
    background: rgba(255,255,255,.07); cursor: pointer; font-family: inherit;
    backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
    box-shadow: 0 10px 26px rgba(0,0,0,.3);
    animation: cardin .5s ease both; transition: transform .18s; }
  .card:active { transform: scale(.97); }
  @keyframes cardin { from { opacity: 0; transform: translateY(16px) scale(.97); }
    to { opacity: 1; transform: translateY(0) scale(1); } }
  .poster { position: relative; height: 118px; display: flex; align-items: flex-end;
    padding: 10px; font-weight: 800; font-size: 20px; line-height: 1.05;
    text-shadow: 0 2px 10px rgba(0,0,0,.55);
    background-size: cover; background-position: center; }
  .poster::after { content: ""; position: absolute; inset: 0;
    background: linear-gradient(180deg, transparent 52%, rgba(5,6,20,.55)); }
  .poster .ini { position: relative; z-index: 1; }
  .badge { position: absolute; top: 8px; z-index: 1; font-size: 10px; font-weight: 700;
    letter-spacing: .4px; padding: 3px 8px; border-radius: 999px;
    background: rgba(8,10,28,.62); border: 1px solid rgba(255,255,255,.28);
    backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
  .badge.cat { left: 8px; }
  .badge.q { right: 8px; background: linear-gradient(90deg, rgba(47,123,255,.85), rgba(255,51,85,.85));
    border-color: transparent; }
  .meta { padding: 10px 11px 12px; }
  .meta b { display: block; font-size: 13px; line-height: 1.3; min-height: 34px;
    overflow: hidden; }
  .meta span { font-size: 11px; opacity: .72; }
  .skel { border-radius: 16px; overflow: hidden; border: 1px solid rgba(255,255,255,.1);
    background: rgba(255,255,255,.06); }
  .skel .sp { height: 118px; }
  .skel .sl { height: 12px; margin: 12px 11px 8px; border-radius: 6px; }
  .skel .sl.short { width: 55%; margin-bottom: 14px; }
  .shimmer { background: linear-gradient(100deg, rgba(255,255,255,.05) 40%,
    rgba(255,255,255,.16) 50%, rgba(255,255,255,.05) 60%);
    background-size: 220% 100%; animation: shimmer 1.25s linear infinite; }
  @keyframes shimmer { from { background-position: 130% 0; }
    to { background-position: -90% 0; } }
  .state { text-align: center; padding: 38px 16px; opacity: .92; font-size: 14px;
    line-height: 1.55; animation: rise .45s ease both; }
  .state button { margin-top: 14px; }
  .btn { position: relative; overflow: hidden; width: 100%; border: 0;
    border-radius: 13px; padding: 13px; color: #fff; font-weight: 800;
    font-size: 15px; cursor: pointer; font-family: inherit;
    background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
    box-shadow: 0 10px 24px rgba(139,61,255,.4); transition: transform .18s, opacity .2s; }
  .btn:active { transform: scale(.98); }
  .btn::after { content: ""; position: absolute; top: 0; bottom: 0; width: 45%;
    left: -60%; transform: skewX(-18deg);
    background: linear-gradient(90deg, transparent, rgba(255,255,255,.38), transparent);
    animation: shine 2.8s ease-in-out infinite; }
  @keyframes shine { 0%, 55% { left: -60%; } 85%, 100% { left: 125%; } }
  .btn:disabled { opacity: .55; }
  .btn.ghost { background: rgba(255,255,255,.12);
    border: 1px solid rgba(255,255,255,.25); box-shadow: none; }
  .btn.ghost::after { display: none; }
  /* ---------- sheet detail ---------- */
  #sheet { position: fixed; inset: 0; background: rgba(4,6,18,.72); display: none;
    align-items: flex-end; z-index: 10; }
  #sheet.open { display: flex; animation: fadein .25s ease both; }
  @keyframes fadein { from { opacity: 0; } to { opacity: 1; } }
  .sheetbox { width: 100%; max-width: 560px; margin: 0 auto;
    background: rgba(25,18,56,.92); border: 1px solid rgba(255,255,255,.16);
    border-bottom: 0; border-radius: 22px 22px 0 0;
    padding: 18px 16px calc(18px + env(safe-area-inset-bottom));
    backdrop-filter: blur(18px); -webkit-backdrop-filter: blur(18px);
    animation: slideup .34s cubic-bezier(.2,.9,.25,1) both; }
  @keyframes slideup { from { transform: translateY(56px); opacity: .4; }
    to { transform: translateY(0); opacity: 1; } }
  .sheetbox h2 { font-size: 17px; line-height: 1.3; margin-bottom: 6px; }
  .sheetbox .info { font-size: 13px; opacity: .78; margin-bottom: 15px; line-height: 1.65; }
  .sheetbox .btn { margin-top: 9px; }
  .toast { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%);
    background: rgba(10,12,30,.95); border: 1px solid rgba(255,255,255,.25);
    border-radius: 999px; padding: 10px 16px; font-size: 13px; display: none;
    z-index: 20; max-width: 92vw; text-align: center; }
  /* ---------- tab Katalog / Studio ---------- */
  .tabs { display: flex; gap: 8px; margin-top: 14px; padding: 5px;
    border-radius: 16px; background: rgba(18,16,48,.55);
    border: 1px solid rgba(255,255,255,.14);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
    animation: rise .55s .05s ease both; }
  .tab { flex: 1; border: 0; border-radius: 12px; padding: 11px;
    background: transparent; color: rgba(255,255,255,.75);
    font-weight: 800; font-size: 14px; cursor: pointer; font-family: inherit;
    transition: background .25s, color .25s, transform .18s; }
  .tab:active { transform: scale(.97); }
  .tab.on { color: #fff;
    background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
    box-shadow: 0 6px 18px rgba(139,61,255,.45); }
  .panel { margin-top: 14px; border-radius: 18px; padding: 16px;
    background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 12px 30px rgba(0,0,0,.3); animation: rise .5s ease both; }
  .panel h2 { font-size: 15px; margin-bottom: 10px; }
  .saldo-num { font-size: 30px; font-weight: 900; letter-spacing: .2px;
    background: linear-gradient(90deg,#7dd3fc,#c084fc,#fb7185);
    -webkit-background-clip: text; background-clip: text; color: transparent; }
  .saldo-sub { font-size: 12px; opacity: .78; margin-top: 3px; line-height: 1.6; }
  .row { display: flex; justify-content: space-between; gap: 10px;
    padding: 10px 0; border-top: 1px solid rgba(255,255,255,.1);
    font-size: 13px; line-height: 1.45; }
  .row:first-of-type { border-top: 0; }
  .row .st { flex: none; font-size: 11px; font-weight: 700; height: fit-content;
    padding: 3px 9px; border-radius: 999px;
    background: rgba(139,61,255,.3); border: 1px solid rgba(196,132,252,.55); }
  .row .amt { flex: none; font-weight: 800; }
  .row .amt.plus { color: #6ee7b7; } .row .amt.minus { color: #fda4af; }
  .fmt { white-space: pre-wrap; font-family: ui-monospace, Menlo, monospace;
    font-size: 12.5px; line-height: 1.65; background: rgba(5,6,20,.45);
    border: 1px solid rgba(255,255,255,.13); border-radius: 13px; padding: 12px; }
  .note { font-size: 12px; opacity: .75; line-height: 1.6; margin-top: 10px; }
  /* ---------- tab Downloader ---------- */
  .dl-panel { margin-top: 14px; border-radius: 20px; padding: 17px 15px;
    background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.14);
    backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
    box-shadow: 0 12px 30px rgba(0,0,0,.3); animation: rise .55s .1s ease both; }
  .dl-panel h2 { font-size: 21px; line-height: 1.2; }
  .dl-lead { font-size: 13px; opacity: .78; line-height: 1.55; margin-top: 5px; }
  .dl-platforms { display: flex; gap: 8px; margin-top: 15px; }
  .dl-platform { flex: 1; border: 1px solid rgba(255,255,255,.18);
    background: rgba(255,255,255,.07); color: rgba(255,255,255,.8);
    border-radius: 13px; padding: 10px 4px; font-size: 12.5px; font-weight: 800;
    font-family: inherit; cursor: pointer; transition: all .25s; }
  .dl-platform:active { transform: scale(.95); }
  .dl-platform.on { color: #fff; border-color: rgba(196,132,252,.8);
    background: linear-gradient(135deg, rgba(47,123,255,.35), rgba(139,61,255,.35), rgba(255,51,85,.3));
    box-shadow: 0 8px 20px rgba(139,61,255,.35); }
  .dl-platform:disabled { opacity: .45; }
  .dl-inputbox { position: relative; margin-top: 12px; }
  #dl-url { width: 100%; border: 1.5px solid rgba(255,255,255,.2);
    background: rgba(5,6,20,.45); color: #fff; border-radius: 15px;
    padding: 15px 86px 15px 14px; font-size: 14.5px; outline: none;
    font-family: inherit; transition: border-color .25s, box-shadow .25s; }
  #dl-url:focus { border-color: rgba(139,61,255,.9);
    box-shadow: 0 0 0 4px rgba(139,61,255,.18); }
  #dl-url::placeholder { color: rgba(255,255,255,.45); }
  #dl-paste { position: absolute; right: 7px; top: 50%;
    transform: translateY(-50%) scale(.85); border: 1px solid rgba(255,255,255,.25);
    background: rgba(255,255,255,.13); color: #fff; border-radius: 10px;
    padding: 8px 11px; font-size: 12px; font-weight: 800; font-family: inherit;
    opacity: 0; pointer-events: none; transition: all .25s cubic-bezier(.2,.9,.25,1); }
  .dl-inputbox.focus #dl-paste, .dl-inputbox.has #dl-paste {
    opacity: 1; pointer-events: auto; transform: translateY(-50%) scale(1); }
  .dl-hint { margin-top: 9px; font-size: 11.5px; opacity: .72; line-height: 1.45; }
  .dl-skel { display: none; margin-top: 16px; border-radius: 16px; overflow: hidden;
    border: 1px solid rgba(255,255,255,.12); background: rgba(255,255,255,.06); }
  .dl-skel.show { display: block; animation: rise .4s ease both; }
  .dl-skel .sp { height: 168px; }
  .dl-skel .sl { height: 13px; margin: 14px 14px 8px; border-radius: 6px; }
  .dl-skel .sl.short { width: 52%; margin-bottom: 16px; }
  .dl-result { display: none; margin-top: 16px; }
  .dl-result.show { display: block; animation: rise .5s cubic-bezier(.2,.9,.25,1) both; }
  .dl-thumb { position: relative; height: 190px; border-radius: 16px; overflow: hidden;
    background: linear-gradient(135deg, #123a7a, #5b2ea6 48%, #c22a4d);
    background-size: cover; background-position: center; }
  .dl-thumb::after { content: ""; position: absolute; inset: 0;
    background: linear-gradient(180deg, transparent 55%, rgba(4,6,20,.65)); }
  .dl-src { position: absolute; left: 10px; top: 10px; z-index: 2;
    background: rgba(4,6,20,.68); border: 1px solid rgba(255,255,255,.28);
    border-radius: 999px; padding: 5px 10px; font-size: 11px; font-weight: 900;
    letter-spacing: .04em; }
  .dl-dur { position: absolute; right: 10px; bottom: 10px; z-index: 2;
    background: rgba(4,6,20,.78); border: 1px solid rgba(255,255,255,.25);
    border-radius: 8px; padding: 3px 8px; font-size: 11.5px; font-weight: 800; }
  .dl-title { font-size: 16.5px; font-weight: 900; line-height: 1.35; margin-top: 13px; }
  .dl-meta { font-size: 12.5px; opacity: .74; margin-top: 4px; }
  .dl-seg { position: relative; display: flex; margin-top: 16px; padding: 5px;
    border-radius: 14px; background: rgba(5,6,20,.5);
    border: 1px solid rgba(255,255,255,.14); }
  .dl-seg-pill { position: absolute; top: 5px; bottom: 5px; left: 5px;
    width: calc(50% - 5px); border-radius: 10px;
    background: linear-gradient(90deg, #2f7bff, #8b3dff);
    box-shadow: 0 6px 16px rgba(139,61,255,.4);
    transition: left .35s cubic-bezier(.2,.9,.25,1); }
  .dl-seg.audio .dl-seg-pill { left: 50%; }
  .dl-seg button { flex: 1; position: relative; z-index: 1; border: 0;
    background: transparent; color: rgba(255,255,255,.68); padding: 10px;
    font-weight: 900; font-size: 13.5px; font-family: inherit; cursor: pointer;
    transition: color .25s; }
  .dl-seg button.on { color: #fff; }
  .dl-formats { margin-top: 11px; display: flex; flex-direction: column; gap: 8px; }
  .dl-fmt { display: flex; align-items: center; gap: 11px; width: 100%;
    text-align: left; border: 1.5px solid rgba(255,255,255,.13);
    background: rgba(255,255,255,.06); color: #fff; border-radius: 14px;
    padding: 12px 13px; font-family: inherit; cursor: pointer;
    transition: border-color .22s, background .22s, transform .18s;
    animation: cardin .45s cubic-bezier(.2,.9,.25,1) both; }
  .dl-fmt:active { transform: scale(.985); }
  .dl-fmt.on { border-color: rgba(196,132,252,.9);
    background: linear-gradient(135deg, rgba(47,123,255,.22), rgba(139,61,255,.22), rgba(255,51,85,.16)); }
  .dl-fmt:disabled { opacity: .45; }
  .dl-radio { flex: none; width: 20px; height: 20px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,.4); display: grid; place-items: center; }
  .dl-radio::after { content: ""; width: 10px; height: 10px; border-radius: 50%;
    background: linear-gradient(135deg, #2f7bff, #ff3355);
    transform: scale(0); transition: transform .25s cubic-bezier(.2,1.4,.4,1); }
  .dl-fmt.on .dl-radio { border-color: #c084fc; }
  .dl-fmt.on .dl-radio::after { transform: scale(1); }
  .dl-fmain { flex: 1; min-width: 0; }
  .dl-fmain b { font-size: 14.5px; }
  .dl-fmain span { display: block; font-size: 11.5px; opacity: .7; margin-top: 1px; }
  .dl-fsize { font-size: 12.5px; font-weight: 800; white-space: nowrap; }
  .dl-progress { display: none; margin-top: 16px; border-radius: 16px; padding: 15px;
    background: rgba(5,6,20,.45); border: 1px solid rgba(255,255,255,.14); }
  .dl-progress.show { display: block; animation: rise .45s ease both; }
  .dl-prow { display: flex; justify-content: space-between; align-items: baseline; }
  .dl-pct { font-size: 22px; font-weight: 900;
    background: linear-gradient(90deg, #7dd3fc, #c084fc, #fb7185);
    -webkit-background-clip: text; background-clip: text; color: transparent; }
  .dl-bar { height: 11px; border-radius: 999px; background: rgba(255,255,255,.12);
    overflow: hidden; margin-top: 11px; }
  .dl-bar i { display: block; height: 100%; width: 0%; border-radius: 999px;
    background: linear-gradient(90deg, #2f7bff, #8b3dff, #ff3355);
    background-size: 200% 100%; animation: dlbarflow 1.2s linear infinite;
    transition: width .3s linear; }
  @keyframes dlbarflow { from { background-position: 0 0; } to { background-position: 200% 0; } }
  .dl-step { font-size: 12px; opacity: .78; margin-top: 9px; min-height: 17px; }
  .dl-success { display: none; text-align: center; margin-top: 16px;
    border-radius: 16px; padding: 19px 15px;
    background: linear-gradient(160deg, rgba(47,123,255,.16), rgba(139,61,255,.14), rgba(255,51,85,.12));
    border: 1px solid rgba(196,132,252,.45); }
  .dl-success.show { display: block; animation: rise .5s cubic-bezier(.2,.9,.25,1) both; }
  .dl-check { width: 62px; height: 62px; margin: 0 auto 10px; border-radius: 50%;
    border: 3px solid #c084fc; display: grid; place-items: center;
    font-size: 30px; font-weight: 900; }
  .dl-history { margin-top: 14px; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation: none !important; transition: none !important; }
  }
</style>
</head>
<body>
<div class="bg" id="bg">
  <div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div>
</div>
<div class="wrap">
  <header class="hero">
    <img class="glow" src="/api/avatar" alt="" onerror="this.remove()">
    <div class="avatar-ring"><div class="avatar-in">A<img src="/api/avatar" alt="Aiverse" onerror="this.remove()" style="position:absolute;inset:0"></div></div>
    <div class="titles">
      <h1>Aiverse</h1>
      <div class="sub">Katalog • Studio • Downloader</div>
      <span class="stats" id="stats">Memuat gudang...</span>
    </div>
    <div class="ver">v${VERSION}</div>
  </header>
  <nav class="tabs">
    <button class="tab on" id="tab-katalog">Katalog</button>
    <button class="tab" id="tab-studio">Studio</button>
    <button class="tab" id="tab-downloader">Downloader</button>
  </nav>
  <section id="view-studio" style="display:none"></section>
  <section id="view-downloader" style="display:none">
    <div class="dl-panel">
      <h2>Unduh media dari link</h2>
      <p class="dl-lead">Tempel link YouTube atau TikTok, pilih kualitasnya, hasil dikirim langsung ke chat Telegram kamu. Beta khusus admin, maksimal 60 menit dan 48 MB.</p>
      <div class="dl-platforms">
        <button class="dl-platform on" data-platform="youtube">YouTube</button>
        <button class="dl-platform" data-platform="tiktok">TikTok</button>
        <button class="dl-platform" disabled>Instagram segera</button>
      </div>
      <div class="dl-inputbox" id="dl-inputbox">
        <input id="dl-url" type="url" placeholder="youtube.com/watch?v=..." autocomplete="off" spellcheck="false">
        <button id="dl-paste" type="button">Tempel</button>
      </div>
      <div class="dl-hint" id="dl-hint">Video, Shorts, dan YouTube Music didukung.</div>
      <button class="btn" id="dl-fetch" type="button">Ambil Media</button>
      <div class="dl-skel" id="dl-skel">
        <div class="sp shimmer"></div>
        <div class="sl shimmer"></div>
        <div class="sl short shimmer"></div>
      </div>
      <div class="dl-result" id="dl-result">
        <div class="dl-thumb" id="dl-thumb">
          <span class="dl-src" id="dl-src">YOUTUBE</span>
          <span class="dl-dur" id="dl-dur"></span>
        </div>
        <div class="dl-title" id="dl-title"></div>
        <div class="dl-meta" id="dl-meta"></div>
        <div class="dl-seg" id="dl-seg">
          <div class="dl-seg-pill"></div>
          <button type="button" data-mode="video" class="on">Video</button>
          <button type="button" data-mode="audio">Audio</button>
        </div>
        <div class="dl-formats" id="dl-formats"></div>
        <p class="note" id="dl-note"></p>
        <button class="btn" id="dl-download" type="button">Siapkan</button>
        <div class="dl-progress" id="dl-progress">
          <div class="dl-prow"><b id="dl-ptitle">Menyiapkan file</b><span class="dl-pct" id="dl-pct">0%</span></div>
          <div class="dl-bar"><i id="dl-barfill"></i></div>
          <div class="dl-step" id="dl-step">Menunggu worker</div>
        </div>
        <div class="dl-success" id="dl-success">
          <div class="dl-check">✓</div>
          <b>File terkirim ke chat</b>
          <p class="note" id="dl-success-text"></p>
          <button class="btn ghost" id="dl-again" type="button">Unduh Link Lain</button>
        </div>
      </div>
    </div>
    <div class="panel dl-history">
      <h2>Terakhir diunduh</h2>
      <div id="dl-history-list"><div class="note">Memuat riwayat...</div></div>
    </div>
  </section>
  <div id="view-katalog">
  <div class="toolbar">
    <input id="q" type="search" placeholder="Cari judul, kualitas, kategori..." autocomplete="off">
    <div id="chips"></div>
  </div>
  <div class="headrow"><b id="head">Terbaru</b><span id="count"></span></div>
  <div id="grid"></div>
  <div id="state" class="state">Memuat katalog...</div>
  </div>
</div>
<div id="sheet"><div class="sheetbox" id="sheetbox"></div></div>
<div class="toast" id="toast"></div>
<script>
(function () {
  var tg = window.Telegram && window.Telegram.WebApp;
  if (tg) { tg.ready(); tg.expand(); }
  // Taburan bintang ringan di background (sekali buat, animasi CSS).
  var bg = document.getElementById("bg");
  for (var s = 0; s < 34; s++) {
    var star = document.createElement("span");
    star.className = "star";
    var size = (Math.random() * 2 + 1).toFixed(1);
    star.style.width = size + "px"; star.style.height = size + "px";
    star.style.left = (Math.random() * 100) + "%";
    star.style.top = (Math.random() * 100) + "%";
    star.style.animationDelay = (Math.random() * 3.4) + "s";
    bg.appendChild(star);
  }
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
    el("stats").textContent = files.length + " file di gudang";
    el("grid").innerHTML = list.map(function (f, i) {
      var badges = '<span class="badge cat">' + esc(f.category) + "</span>" +
        (f.quality ? '<span class="badge q">' + esc(f.quality) + "p</span>" : "");
      var poster = f.poster
        ? '<div class="poster" style="background-image:url(&quot;' + esc(f.poster) + '&quot;)">' + badges + "</div>"
        : '<div class="poster" style="background:' + (GRAD[f.category] || GRAD.Film) + '">' +
          badges + '<span class="ini">' + initials(f.title) + "</span></div>";
      var meta = [f.sizeText, f.durationText].filter(Boolean).join(" • ");
      var delay = Math.min(i, 11) * 45;
      return '<button class="card" data-id="' + esc(f.id) + '" style="animation-delay:' + delay + 'ms">' + poster +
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
  function skeleton() {
    var html = "";
    for (var i = 0; i < 6; i++) {
      html += '<div class="skel"><div class="sp shimmer"></div>' +
        '<div class="sl shimmer"></div><div class="sl short shimmer"></div></div>';
    }
    el("grid").innerHTML = html;
  }
  function load() {
    if (!tg || !tg.initData) {
      el("grid").innerHTML = "";
      el("state").style.display = "block";
      el("state").innerHTML = "Katalog ini dibuka dari dalam Telegram ya.<br>" +
        "Chat bot Aiverse lalu ketuk tombol Buka Katalog.";
      el("stats").textContent = "Buka dari Telegram";
      return;
    }
    skeleton();
    el("state").style.display = "none";
    api({ action: "list" }).then(function (data) {
      files = data.files || [];
      render();
    }).catch(function (err) {
      el("grid").innerHTML = "";
      el("state").style.display = "block";
      el("state").innerHTML = esc(err.message) +
        '<br><button class="btn" id="retry" style="max-width:260px">Coba lagi</button>';
      el("retry").onclick = load;
    });
  }
  el("q").addEventListener("input", function (e) { query = e.target.value.trim(); render(); });
  function fmtNum(n) { return Number(n || 0).toLocaleString("id-ID"); }
  function renderStudio(d) {
    var betaLine = d.banned ? "Akun ini dibatasi admin."
      : d.beta ? "Akses beta Studio aktif" + (d.clientMode ? " (mode klien)" : "") + "."
      : "Studio klien masih beta undangan. Minta akses ke admin, lalu token trial diberikan.";
    var jobs = (d.jobs || []).map(function (j) {
      return '<div class="row"><span>' + esc(j.title) +
        (j.voice ? '<br><small>Suara ' + esc(j.voice) + " universal</small>" : "") +
        (j.chargedTokens ? '<br><small>' + fmtNum(j.chargedTokens) + " token</small>" : "") +
        '</span><span class="st">' + esc(j.statusLabel) + "</span></div>";
    }).join("") || '<div class="note">Belum ada job. Kirim rekaman ke chat bot untuk mulai.</div>';
    var ledger = (d.ledger || []).map(function (e) {
      var plus = e.amount > 0;
      return '<div class="row"><span>' + esc(e.note || e.type) + '</span>' +
        '<span class="amt ' + (plus ? "plus" : "minus") + '">' +
        (plus ? "+" : "") + fmtNum(e.amount) + "</span></div>";
    }).join("") || '<div class="note">Belum ada transaksi token.</div>';
    el("view-studio").innerHTML =
      '<div class="panel"><h2>Saldo Token Studio</h2>' +
      '<div class="saldo-num">' + fmtNum(d.balance) + ' token</div>' +
      '<div class="saldo-sub">Cukup ±' + d.videosLeft + " video • 1 video " +
      fmtNum(d.tokenPerVideo) + " token (setara Rp500)" +
      (d.hold ? "<br>Ditahan job aktif: " + fmtNum(d.hold) + " token" : "") +
      "<br>" + esc(betaLine) + "</div></div>" +
      '<div class="panel"><h2>Antrean dan Hasil Saya</h2>' + jobs + "</div>" +
      '<div class="panel"><h2>Cara Kirim Rekaman</h2>' +
      '<div class="fmt">Judul: Lab rahasia\\nGame: Project Deadzone\\nMisi: cari serum\\nSuara: cowo\\nCatatan: tegang, jangan spoiler akhir</div>' +
      '<div class="note">Kirim rekaman sebagai File/Dokumen langsung ke chat bot dengan caption format di atas. Maksimal 10 menit dan 1 GB, satu job aktif per akun. Preview hasil dikirim ke chat dengan tombol Setujui/Revisi.</div></div>' +
      '<div class="panel"><h2>Riwayat Token</h2>' + ledger + "</div>";
  }
  var studioLoaded = false;
  function showTab(name) {
    var studio = name === "studio";
    var downloader = name === "downloader";
    el("tab-katalog").className = "tab" + (!studio && !downloader ? " on" : "");
    el("tab-studio").className = "tab" + (studio ? " on" : "");
    el("tab-downloader").className = "tab" + (downloader ? " on" : "");
    el("view-katalog").style.display = (studio || downloader) ? "none" : "";
    el("view-studio").style.display = studio ? "" : "none";
    el("view-downloader").style.display = downloader ? "" : "none";
    if (downloader && !dlHistoryLoaded) dlLoadHistory();
    if (studio && !studioLoaded) {
      el("view-studio").innerHTML = '<div class="panel">Memuat Studio...</div>';
      api({ action: "studio" }).then(function (d) {
        studioLoaded = true; renderStudio(d);
      }).catch(function (err) {
        el("view-studio").innerHTML = '<div class="panel">' + esc(err.message) + "</div>";
      });
    }
  }
  el("tab-katalog").onclick = function () { showTab("katalog"); };
  el("tab-studio").onclick = function () { showTab("studio"); };
  el("tab-downloader").onclick = function () { showTab("downloader"); };
  // ---------- tab Downloader ----------
  var dlPlatform = "youtube", dlMode = "video", dlFormat = null;
  var dlProbeJob = null, dlPollTimer = null, dlBusy = false;
  var DL_HINT = {
    youtube: "Video, Shorts, dan YouTube Music didukung.",
    tiktok: "Video TikTok tanpa watermark bila tersedia."
  };
  var DL_PLACEHOLDER = {
    youtube: "youtube.com/watch?v=...",
    tiktok: "tiktok.com/@pengguna/video/..."
  };
  function dlApi(payload) {
    payload.initData = tg ? tg.initData : "";
    return fetch("/api/download", {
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
  function dlSize(bytes) {
    if (!bytes) return "";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(1).replace(".", ",") + " MB";
    return Math.round(bytes / 1024) + " KB";
  }
  function dlDur(sec) {
    if (!sec) return "";
    var m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function dlSetPlatform(p) {
    dlPlatform = p;
    Array.prototype.forEach.call(document.querySelectorAll(".dl-platform"), function (b) {
      b.className = "dl-platform" + (b.getAttribute("data-platform") === p ? " on" : "");
    });
    el("dl-url").placeholder = DL_PLACEHOLDER[p];
    el("dl-hint").textContent = DL_HINT[p];
  }
  Array.prototype.forEach.call(document.querySelectorAll(".dl-platform"), function (b) {
    b.onclick = function () {
      var p = b.getAttribute("data-platform");
      if (p) dlSetPlatform(p);
    };
  });
  var dlInput = el("dl-url"), dlInputbox = el("dl-inputbox");
  dlInput.addEventListener("focus", function () { dlInputbox.className = "dl-inputbox focus"; });
  dlInput.addEventListener("blur", function () {
    dlInputbox.className = "dl-inputbox" + (dlInput.value.trim() ? " has" : "");
  });
  dlInput.addEventListener("input", function () {
    dlInputbox.className = "dl-inputbox focus" + (dlInput.value.trim() ? " has" : "");
    var v = dlInput.value.toLowerCase();
    if (v.indexOf("tiktok") !== -1) dlSetPlatform("tiktok");
    else if (v.indexOf("youtu") !== -1) dlSetPlatform("youtube");
    else if (v.indexOf("instagram") !== -1) toast("Instagram belum didukung, segera ya");
  });
  el("dl-paste").onclick = function () {
    if (navigator.clipboard && navigator.clipboard.readText) {
      navigator.clipboard.readText().then(function (t) {
        if (t) {
          dlInput.value = t;
          dlInput.dispatchEvent(new Event("input"));
        } else toast("Clipboard kosong");
      }).catch(function () { toast("Clipboard tidak bisa dibaca, tempel manual ya"); });
    } else toast("Clipboard tidak bisa dibaca, tempel manual ya");
  };
  function dlStopPoll() {
    if (dlPollTimer) { clearTimeout(dlPollTimer); dlPollTimer = null; }
  }
  function dlPoll(jobId, onDone) {
    dlStopPoll();
    var tick = function () {
      dlApi({ action: "status", jobId: jobId }).then(function (d) {
        var job = d.job;
        if (job.kind === "download") {
          el("dl-progress").className = "dl-progress show";
          el("dl-barfill").style.width = (job.progress || 0) + "%";
          el("dl-pct").textContent = (job.progress || 0) + "%";
          el("dl-step").textContent = job.step || job.status;
        }
        if (job.status === "siap" || job.status === "selesai" || job.status === "gagal") {
          onDone(job);
          return;
        }
        dlPollTimer = setTimeout(tick, 2000);
      }).catch(function (err) {
        dlPollTimer = setTimeout(tick, 4000);
      });
    };
    tick();
  }
  function dlRenderFormats() {
    var probe = dlProbeJob && dlProbeJob.probe;
    if (!probe) return;
    var list = (probe.formats && probe.formats[dlMode]) || [];
    var firstOk = null;
    list.forEach(function (f) { if (!firstOk && f.available && !f.tooBig) firstOk = f; });
    if (!list.some(function (f) { return f.id === dlFormat && f.available && !f.tooBig; })) {
      dlFormat = firstOk ? firstOk.id : null;
    }
    el("dl-formats").innerHTML = list.map(function (f, i) {
      var dis = !f.available || f.tooBig;
      var desc = f.desc + (f.tooBig ? " • melewati batas 48 MB" : "");
      return '<button type="button" class="dl-fmt' + (f.id === dlFormat ? " on" : "") +
        '" data-fmt="' + esc(f.id) + '" style="animation-delay:' + (i * 70) + 'ms"' +
        (dis ? " disabled" : "") + '><span class="dl-radio"></span>' +
        '<span class="dl-fmain"><b>' + esc(f.label) + "</b><span>" + esc(desc) +
        '</span></span><span class="dl-fsize">' + esc(dlSize(f.size)) + "</span></button>";
    }).join("") || '<div class="note">Format tidak tersedia.</div>';
    Array.prototype.forEach.call(el("dl-formats").children, function (b) {
      b.onclick = function () { dlFormat = b.getAttribute("data-fmt"); dlRenderFormats(); };
    });
    var chosen = list.filter(function (f) { return f.id === dlFormat; })[0];
    el("dl-download").textContent = chosen ? "Siapkan " + chosen.label : "Format tidak tersedia";
    el("dl-download").disabled = !chosen || dlBusy;
    el("dl-note").textContent = "Hasil dikirim ke chat Telegram kamu. Unduhan yang sama berikutnya terkirim instan dari cache.";
  }
  function dlShowProbe(job) {
    dlProbeJob = job;
    var p = job.probe;
    el("dl-skel").className = "dl-skel";
    el("dl-result").className = "dl-result show";
    el("dl-src").textContent = job.platform.toUpperCase();
    el("dl-dur").textContent = dlDur(p.duration);
    el("dl-thumb").style.backgroundImage = p.thumbnail
      ? 'url("' + String(p.thumbnail).replace(/"/g, "") + '")' : "";
    el("dl-title").textContent = p.title;
    el("dl-meta").textContent = [p.uploader, dlDur(p.duration)].filter(Boolean).join(" • ");
    dlMode = "video"; dlFormat = null;
    el("dl-seg").className = "dl-seg";
    Array.prototype.forEach.call(el("dl-seg").querySelectorAll("button"), function (b) {
      b.className = b.getAttribute("data-mode") === "video" ? "on" : "";
    });
    el("dl-progress").className = "dl-progress";
    el("dl-success").className = "dl-success";
    dlRenderFormats();
  }
  el("dl-fetch").onclick = function () {
    if (dlBusy) return;
    var url = dlInput.value.trim();
    if (!url) { toast("Tempel link dulu ya"); dlInput.focus(); return; }
    dlBusy = true;
    var btn = el("dl-fetch");
    btn.disabled = true; btn.textContent = "Mengambil info media...";
    el("dl-result").className = "dl-result";
    el("dl-skel").className = "dl-skel show";
    dlApi({ action: "probe", url: url }).then(function (d) {
      dlPoll(d.job.id, function (job) {
        dlBusy = false;
        btn.disabled = false; btn.textContent = "Ambil Media";
        if (job.status === "gagal") {
          el("dl-skel").className = "dl-skel";
          toast(job.error || "Gagal mengambil info media");
          return;
        }
        dlShowProbe(job);
      });
    }).catch(function (err) {
      dlBusy = false;
      btn.disabled = false; btn.textContent = "Ambil Media";
      el("dl-skel").className = "dl-skel";
      toast(err.message);
    });
  };
  Array.prototype.forEach.call(el("dl-seg").querySelectorAll("button"), function (b) {
    b.onclick = function () {
      dlMode = b.getAttribute("data-mode");
      el("dl-seg").className = "dl-seg" + (dlMode === "audio" ? " audio" : "");
      Array.prototype.forEach.call(el("dl-seg").querySelectorAll("button"), function (x) {
        x.className = x.getAttribute("data-mode") === dlMode ? "on" : "";
      });
      dlRenderFormats();
    };
  });
  el("dl-download").onclick = function () {
    if (dlBusy || !dlProbeJob || !dlFormat) return;
    dlBusy = true;
    el("dl-download").disabled = true;
    el("dl-success").className = "dl-success";
    el("dl-progress").className = "dl-progress show";
    el("dl-barfill").style.width = "0%";
    el("dl-pct").textContent = "0%";
    el("dl-step").textContent = "Menunggu worker";
    dlApi({ action: "download", jobId: dlProbeJob.id, mode: dlMode, formatId: dlFormat })
      .then(function (d) {
        el("dl-ptitle").textContent = "Menyiapkan " + (d.job.formatLabel || "file");
        if (d.job.status === "selesai") { dlDone(d.job); return; }
        dlPoll(d.job.id, dlDone);
      }).catch(function (err) {
        dlBusy = false;
        el("dl-download").disabled = false;
        el("dl-progress").className = "dl-progress";
        toast(err.message);
      });
  };
  function dlDone(job) {
    dlBusy = false;
    el("dl-download").disabled = false;
    el("dl-progress").className = "dl-progress";
    if (job.status === "gagal") {
      toast(job.error || "Unduhan gagal, coba lagi ya");
      return;
    }
    el("dl-success-text").textContent =
      (job.formatLabel || "") + (job.resultSize ? " • " + dlSize(job.resultSize) : "") +
      " sudah masuk chat bot ini.";
    el("dl-success").className = "dl-success show";
    dlLoadHistory();
  }
  el("dl-again").onclick = function () {
    dlInput.value = "";
    dlInputbox.className = "dl-inputbox";
    el("dl-result").className = "dl-result";
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(function () { dlInput.focus(); }, 400);
  };
  var dlHistoryLoaded = false;
  function dlLoadHistory() {
    dlApi({ action: "history" }).then(function (d) {
      dlHistoryLoaded = true;
      var rows = (d.history || []).map(function (j) {
        var st = j.status === "selesai" ? "Selesai" : j.status === "gagal" ? "Gagal" : "Proses";
        return '<div class="row"><span>' + esc((j.probe && j.probe.title) || j.formatLabel || "Media") +
          "<br><small>" + esc(j.formatLabel || "") +
          (j.resultSize ? " • " + esc(dlSize(j.resultSize)) : "") +
          '</small></span><span class="st">' + st + "</span></div>";
      }).join("");
      el("dl-history-list").innerHTML = rows ||
        '<div class="note">Belum ada unduhan. Tempel link pertamamu di atas.</div>';
    }).catch(function (err) {
      el("dl-history-list").innerHTML = '<div class="note">' + esc(err.message) + "</div>";
    });
  }
  renderChips();
  load();
})();
</script>
</body>
</html>`;
