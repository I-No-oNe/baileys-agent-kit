import { DEFAULT_CONNECTION_CONFIG, fetchLatestWaWebVersion } from "@whiskeysockets/baileys";

// Sockets announce the live web.whatsapp.com revision, so the check that matters
// is that this lookup still works; without it they fall back to a constant
// WhatsApp may already refuse.
const live = await fetchLatestWaWebVersion();
if (!live.isLatest) throw new Error("Could not read the live WhatsApp Web version.", { cause: live.error });

const bundled = DEFAULT_CONNECTION_CONFIG.version.join(".");
console.log(`WhatsApp Web live ${live.version.join(".")} (Baileys bundled ${bundled}).`);
