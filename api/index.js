import { VERSION } from "../lib/aiverse.js";

export default function handler(req, res) {
  res.status(200).json({
    ok: true,
    service: "Aiverse — Assistant Intelligent Multiverse",
    version: VERSION,
    webhook: "/api/webhook",
    miniapp: "/api/app",
    studio: "/api/studio",
    studioSignal: "/api/studio-signal",
    vplayTopup: "/api/vplay-topup",
  });
}
