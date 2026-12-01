import makeWASocket, {
  DisconnectReason,
  isJidStatusBroadcast,
  proto,
  type WASocket,
} from "@whiskeysockets/baileys";
import { createAuthState, type AuthStateFactory } from "./auth";
import { createBaileysLogger } from "./baileys-logger";
import { createCoalescedSaver } from "./coalesced-saver";
import { rememberInboundMedia } from "./inbound";
import { createRecentAccountsCollector, type RecentAccount } from "./recent-accounts";
import { resolveWhatsAppVersion } from "./wa-version";

const delay = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));

class NonRetryableConnectionError extends Error {}

export async function connectWhatsApp(options: {
  accountId?: string;
  attempts?: number;
  timeoutMs?: number;
  prefetchRecentAccountsMs?: number;
  /** Bring your own session store; defaults to the WA_STORAGE_BACKEND one. */
  authState?: AuthStateFactory;
} = {}): Promise<{
  socket: WASocket;
  recentAccounts: RecentAccount[];
  close: () => Promise<void>;
}> {
  const attempts = options.attempts ?? 3;
  const timeoutMs = options.timeoutMs ?? 30_000;
  const shouldPrefetchRecentAccounts = options.prefetchRecentAccountsMs !== undefined;
  const accountId = options.accountId ?? process.env.WA_ACCOUNT_ID ?? "default";
  const { state, saveCreds } = await (options.authState ?? createAuthState)(accountId);
  if (!state.creds.registered && !state.creds.me) throw new Error("WhatsApp is not linked. Run npm run wa:pair.");

  const { version, isLatest } = await resolveWhatsAppVersion();
  if (!isLatest) console.warn("Could not look up the current WhatsApp Web version; using Baileys' bundled fallback.");
  const credentialSaver = createCoalescedSaver(saveCreds);
  const logger = createBaileysLogger();

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const socket = makeWASocket({
      auth: state,
      logger,
      version,
      markOnlineOnConnect: false,
      syncFullHistory: shouldPrefetchRecentAccounts,
      shouldIgnoreJid: isJidStatusBroadcast,
      shouldSyncHistoryMessage: ({ syncType }) => shouldPrefetchRecentAccounts
        || syncType === proto.HistorySync.HistorySyncType.ON_DEMAND
        || syncType === proto.HistorySync.HistorySyncType.NON_BLOCKING_DATA,
    });
    rememberInboundMedia(socket);
    const recentAccounts = shouldPrefetchRecentAccounts ? createRecentAccountsCollector(socket.ev) : undefined;
    socket.ev.on("creds.update", () => {
      credentialSaver.schedule();
    });

    try {
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error("Timed out connecting to WhatsApp.")), timeoutMs);
        socket.ev.on("connection.update", ({ connection, lastDisconnect }) => {
          if (connection === "open") {
            clearTimeout(timeout);
            resolve();
          } else if (connection === "close") {
            clearTimeout(timeout);
            const status = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
            if (status === DisconnectReason.loggedOut) {
              reject(new NonRetryableConnectionError("WhatsApp session logged out. Pair again."));
            } else if (status === 405) {
              reject(new NonRetryableConnectionError(`WhatsApp rejected protocol version ${version.join(".")} (HTTP 405)${isLatest ? "" : " after the version lookup failed"}. Run doctor.`));
            } else {
              reject(lastDisconnect?.error ?? new Error("Connection closed."));
            }
          }
        });
      });
      await recentAccounts?.wait(options.prefetchRecentAccountsMs ?? 0);
      return {
        socket,
        recentAccounts: recentAccounts?.list(100) ?? [],
        close: async () => {
          recentAccounts?.dispose();
          await credentialSaver.flush();
          await saveCreds();
          await socket.end(undefined);
        },
      };
    } catch (error) {
      recentAccounts?.dispose();
      await socket.end(undefined).catch(() => undefined);
      await credentialSaver.flush();
      if (error instanceof NonRetryableConnectionError || attempt === attempts) throw error;
      await delay(attempt * 5_000);
    }
  }

  throw new Error("Unable to connect to WhatsApp.");
}
