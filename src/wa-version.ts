import { fetchLatestBaileysVersion, fetchLatestWaWebVersion } from "@whiskeysockets/baileys";

/**
 * The WhatsApp Web revision to announce. Reads the one web.whatsapp.com serves
 * right now: the Baileys repo constant lags WhatsApp's rollouts, and a stale
 * one is refused with 405 on every connect (1 December 2026). Falls back to the
 * repo constant, then to the bundled one, when the live lookup fails.
 */
export async function resolveWhatsAppVersion() {
  const live = await fetchLatestWaWebVersion();
  return live.isLatest ? live : fetchLatestBaileysVersion();
}
