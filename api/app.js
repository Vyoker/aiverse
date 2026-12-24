import { MINIAPP_HTML } from "../lib/miniapp-page.js";

export default function handler(req, res) {
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(MINIAPP_HTML);
}
