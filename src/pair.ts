import makeWASocket, { DisconnectReason } from "@whiskeysockets/baileys";
import { createAuthState, storageBackendFromEnv, type AuthStateFactory } from "./auth";
import { createBaileysLogger } from "./baileys-logger";
import { createCoalescedSaver } from "./coalesced-saver";
import { acquireLocalAccountLock } from "./local-files";
import { prefersPairingCode } from "./local-region";
import { PAIRING_QR_TTL_MS } from "./pairing/constants";
import { resolveWhatsAppVersion } from "./wa-version";

export type PairingBroker = { url: string; secret: string };
export type BrokerPairingSession = { id: string; shareUrl: string };
export type PairWhatsAppOptions = {
  accountId?: string;
  broker?: PairingBroker;
  brokerSessionId?: string;
  manualQrRefresh?: boolean;
  phoneNumber?: string;
  timeoutMs?: number;
  onQr?: (qr: string) => void | Promise<void>;
  onPairingCode?: (code: string) => void | Promise<void>;
  onShareUrl?: (url: string) => void | Promise<void>;
  /** Bring your own session store; defaults to the WA_STORAGE_BACKEND one. The caller then owns cross-process locking. */
  authState?: AuthStateFactory;
  /** Aborting ends the pairing socket and rejects with "WhatsApp pairing was cancelled." */
  signal?: AbortSignal;
};

function throwIfCancelled(signal: AbortSignal | undefined) {
  if (signal?.aborted) throw new Error("WhatsApp pairing was cancelled.", { cause: signal.reason });
}

export function normalizePairingPhoneNumber(phoneNumber: string): string {
  const normalized = phoneNumber.replace(/\D/g, "");
  if (!/^[1-9]\d{7,14}$/.test(normalized)) {
    throw new Error("Phone number must include its country code, for example +15551234567.");
  }
  return normalized;
}

async function brokerRequest(broker: PairingBroker, body: unknown) {
  const response = await fetch(`${broker.url.replace(/\/$/, "")}/api/pairing`, {
    method: "POST",
    headers: { Authorization: `Bearer ${broker.secret}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const responseBody = await response.text();
  if (!response.ok) {
    let serverError: string | undefined;
    try {
      const parsed = JSON.parse(responseBody) as { error?: unknown };
      if (typeof parsed.error === "string") serverError = parsed.error;
    } catch {
      // HTTP status remains authoritative when the broker returns no usable JSON.
    }
    throw new Error(`Pairing broker returned HTTP ${response.status}${serverError ? `: ${serverError}` : "."}`);
  }
  try {
    return JSON.parse(responseBody) as Record<string, unknown>;
  } catch {
    throw new Error(`Pairing broker returned an unreadable HTTP ${response.status} response.`);
  }
}

export function pairingBrokerFromEnv(): PairingBroker | undefined {
  const url = process.env.PAIRING_BROKER_URL;
  const secret = process.env.PAIRING_BROKER_SECRET;
  if (!url && !secret) return undefined;
  if (!url || !secret) throw new Error("PAIRING_BROKER_URL and PAIRING_BROKER_SECRET must be configured together.");
  return { url, secret };
}

export async function createBrokerPairingSession(broker: PairingBroker): Promise<BrokerPairingSession> {
  const session = await brokerRequest(broker, { operation: "create" });
  return { id: String(session.id), shareUrl: String(session.shareUrl) };
}

export async function pairWhatsApp(options: PairWhatsAppOptions = {}): Promise<void> {
  const phoneNumber = options.phoneNumber ?? process.env.WA_PHONE_NUMBER;
  if (!phoneNumber && !options.broker && prefersPairingCode()) {
    throw new Error("Israel was detected. A phone number with country code is required for one-time-code pairing.");
  }
  const accountId = options.accountId ?? process.env.WA_ACCOUNT_ID ?? "default";
  throwIfCancelled(options.signal);
  const releaseLock = !options.authState && storageBackendFromEnv() === "file"
    ? await acquireLocalAccountLock(accountId)
    : undefined;
  try {
    await pairWhatsAppUnlocked({ ...options, accountId, phoneNumber });
  } finally {
    await releaseLock?.();
  }
}

async function pairWhatsAppUnlocked(options: PairWhatsAppOptions): Promise<void> {
  if (options.manualQrRefresh && (!options.broker || !options.brokerSessionId)) {
    throw new Error("Manual QR refresh requires a pre-created pairing broker session.");
  }
  const accountId = options.accountId ?? process.env.WA_ACCOUNT_ID ?? "default";
  const { state, saveCreds } = await (options.authState ?? createAuthState)(accountId);
  throwIfCancelled(options.signal);
  const { version } = await resolveWhatsAppVersion();
  throwIfCancelled(options.signal);
  const credentialSaver = createCoalescedSaver(saveCreds);
  const pairingTimeoutMs = options.timeoutMs ?? 10 * 60_000;
  const brokerSession = options.broker && !options.brokerSessionId
    ? await createBrokerPairingSession(options.broker)
    : undefined;
  const brokerId = options.brokerSessionId ?? brokerSession?.id;
  const logger = createBaileysLogger();
  if (brokerSession && options.onShareUrl) await options.onShareUrl(brokerSession.shareUrl);

  let finished = false;
  let socket: ReturnType<typeof makeWASocket> | undefined;

  try {
    await new Promise<void>((resolve, reject) => {
      let timeout: ReturnType<typeof setTimeout>;
      let refreshTimer: ReturnType<typeof setInterval> | undefined;
      let socketGeneration = 0;
      let refreshCheckRunning = false;
      let lastRefreshRequestedAt = 0;
      let lastCodeRequestedAt = 0;
      let usingPairingCode = Boolean(options.phoneNumber);
      const onAbort = () => finish(new Error("WhatsApp pairing was cancelled.", { cause: options.signal?.reason }));
      const finish = (error?: unknown) => {
        if (finished) return;
        finished = true;
        clearTimeout(timeout);
        if (refreshTimer) clearInterval(refreshTimer);
        options.signal?.removeEventListener("abort", onAbort);
        if (error) reject(error);
        else resolve();
      };
      timeout = setTimeout(() => finish(new Error("WhatsApp pairing timed out.")), pairingTimeoutMs);
      options.signal?.addEventListener("abort", onAbort, { once: true });

      const connect = () => {
        const generation = ++socketGeneration;
        const nextSocket = makeWASocket({
          auth: state,
          logger,
          version,
          markOnlineOnConnect: false,
          syncFullHistory: false,
          qrTimeout: options.manualQrRefresh ? pairingTimeoutMs + 60_000 : PAIRING_QR_TTL_MS,
        });
        socket = nextSocket;
        nextSocket.ev.on("creds.update", credentialSaver.schedule);
        let codeRequested = false;
        nextSocket.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
          if (finished || generation !== socketGeneration) return;
          try {
            // The first QR event means the socket is ready; requesting a pairing code before that closes the connection.
            if (qr && options.phoneNumber && !codeRequested) {
              codeRequested = true;
              await requestCode(nextSocket, options.phoneNumber);
            }
            if (qr && !usingPairingCode) {
              await Promise.all([
                brokerId && options.broker
                  ? brokerRequest(options.broker, { operation: "update", id: brokerId, qr })
                  : undefined,
                options.onQr?.(qr),
              ]);
            }
            if (connection === "open") {
              await credentialSaver.flush();
              await saveCreds();
              if (brokerId && options.broker) {
                await brokerRequest(options.broker, { operation: "update", id: brokerId, status: "connected" });
              }
              finish();
            } else if (connection === "close") {
              const status = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
              if (status === DisconnectReason.loggedOut) {
                finish(new Error("WhatsApp rejected the session. Clear this account's auth keys and try again."));
              } else {
                await credentialSaver.flush();
                await saveCreds();
                connect();
              }
            }
          } catch (error) {
            finish(error);
          }
        });
      };

      const requestCode = async (targetSocket: ReturnType<typeof makeWASocket>, phoneNumber: string) => {
        usingPairingCode = true;
        const code = await targetSocket.requestPairingCode(normalizePairingPhoneNumber(phoneNumber));
        await Promise.all([
          brokerId && options.broker
            ? brokerRequest(options.broker, { operation: "update", id: brokerId, pairingCode: code })
            : undefined,
          options.onPairingCode?.(code),
        ]);
      };

      const restartForFreshQr = async () => {
        const previousSocket = socket;
        socketGeneration += 1;
        socket = undefined;
        await credentialSaver.flush();
        await saveCreds();
        if (previousSocket) await previousSocket.end(undefined).catch(() => undefined);
        if (!finished) connect();
      };

      const checkForRefreshRequest = async () => {
        if (refreshCheckRunning || !options.manualQrRefresh || !brokerId || !options.broker) return;
        refreshCheckRunning = true;
        try {
          const status = await brokerRequest(options.broker, { operation: "status", id: brokerId });
          const requestedAt = Number(status.refreshRequestedAt ?? 0);
          if (requestedAt > lastRefreshRequestedAt) {
            lastRefreshRequestedAt = requestedAt;
            usingPairingCode = false;
            await restartForFreshQr();
          }
          const codeRequestedAt = Number(status.codeRequestedAt ?? 0);
          const phoneNumber = typeof status.phoneNumber === "string" ? status.phoneNumber : undefined;
          if (codeRequestedAt > lastCodeRequestedAt && phoneNumber && socket) {
            lastCodeRequestedAt = codeRequestedAt;
            try {
              await requestCode(socket, phoneNumber);
            } catch (error) {
              finish(error);
            }
          }
        } catch {
          // A transient broker read should not terminate an otherwise usable pairing session.
        } finally {
          refreshCheckRunning = false;
        }
      };

      if (options.manualQrRefresh) {
        refreshTimer = setInterval(() => void checkForRefreshRequest(), 2_000);
      }
      if (options.signal?.aborted) onAbort();
      else connect();
    });
  } catch (error) {
    if (brokerId && options.broker) {
      await brokerRequest(options.broker, {
        operation: "update",
        id: brokerId,
        status: "failed",
        message: error instanceof Error ? error.message : "Pairing failed.",
      }).catch(() => undefined);
    }
    throw error;
  } finally {
    if (socket) await socket.end(undefined).catch(() => undefined);
  }
}
