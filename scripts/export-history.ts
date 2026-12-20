// Links a fresh session with full history sync and saves chats, contact names and message text
// to a private local file (<state dir>/<account>.history.json). Usage:
//   WA_PHONE_NUMBER=+972... npm run wa:history
import "../src/load-local-env";
import makeWASocket, {
  DisconnectReason,
  isJidStatusBroadcast,
  type WAMessage,
} from "@whiskeysockets/baileys";
import { createFileAuthState } from "../src/auth/file";
import { createBaileysLogger } from "../src/baileys-logger";
import { localStatePath, writePrivateFile } from "../src/local-files";
import { normalizePairingPhoneNumber } from "../src/pair";
import { resolveWhatsAppVersion } from "../src/wa-version";

const IDLE_MS = 90_000;
const MAX_MS = 20 * 60_000;

type StoredMessage = { id: string; fromMe: boolean; sender?: string; pushName?: string; at?: number; text: string };

const accountId = process.env.WA_ACCOUNT_ID ?? "default";
const phoneNumber = process.env.WA_PHONE_NUMBER;
const outputPath = localStatePath(accountId, "history.json");
const chats = new Map<string, { name?: string; messages: Map<string, StoredMessage> }>();
const contacts = new Map<string, { name?: string; notify?: string; phoneNumber?: string; lid?: string }>();

function textOf(message: WAMessage): string | undefined {
  const content = message.message;
  if (!content) return undefined;
  const inner = content.ephemeralMessage?.message ?? content.viewOnceMessage?.message ?? content;
  return inner.conversation
    ?? inner.extendedTextMessage?.text
    ?? inner.imageMessage?.caption?.concat(" [image]")
    ?? inner.videoMessage?.caption?.concat(" [video]")
    ?? (inner.imageMessage ? "[image]" : undefined)
    ?? (inner.videoMessage ? "[video]" : undefined)
    ?? (inner.audioMessage ? "[voice message]" : undefined)
    ?? (inner.stickerMessage ? "[sticker]" : undefined)
    ?? (inner.documentMessage ? `[document ${inner.documentMessage.fileName ?? ""}]`.trim() : undefined)
    ?? (inner.reactionMessage ? `[reaction ${inner.reactionMessage.text ?? ""}]` : undefined);
}

function chat(jid: string) {
  let entry = chats.get(jid);
  if (!entry) chats.set(jid, (entry = { messages: new Map() }));
  return entry;
}

function addMessages(messages: WAMessage[]) {
  for (const message of messages) {
    const jid = message.key.remoteJid;
    const text = textOf(message);
    if (!jid || !message.key.id || !text || isJidStatusBroadcast(jid)) continue;
    chat(jid).messages.set(message.key.id, {
      id: message.key.id,
      fromMe: Boolean(message.key.fromMe),
      sender: message.key.participant ?? undefined,
      pushName: message.pushName ?? undefined,
      at: Number(message.messageTimestamp ?? 0) || undefined,
      text,
    });
    if (!message.key.fromMe && message.pushName && !jid.endsWith("@g.us")) {
      const contact = contacts.get(jid) ?? {};
      contacts.set(jid, { ...contact, notify: contact.notify ?? message.pushName });
    }
  }
}

function addContacts(list: { id: string; name?: string | null; notify?: string | null; verifiedName?: string | null; phoneNumber?: string | null; lid?: string | null }[]) {
  for (const contact of list) {
    const previous = contacts.get(contact.id) ?? {};
    contacts.set(contact.id, {
      name: contact.name ?? previous.name,
      notify: contact.notify ?? contact.verifiedName ?? previous.notify,
      phoneNumber: contact.phoneNumber ?? previous.phoneNumber,
      lid: contact.lid ?? previous.lid,
    });
  }
}

async function save() {
  const output = {
    savedAt: new Date().toISOString(),
    contacts: Object.fromEntries(contacts),
    chats: Object.fromEntries([...chats].map(([jid, entry]) => [jid, {
      name: entry.name,
      messages: [...entry.messages.values()].sort((a, b) => (a.at ?? 0) - (b.at ?? 0)),
    }])),
  };
  await writePrivateFile(outputPath, JSON.stringify(output));
}

async function main() {
  const { state, saveCreds } = await createFileAuthState(accountId);
  if (!state.creds.registered && !phoneNumber) throw new Error("Set WA_PHONE_NUMBER to link with a one-time code.");
  const { version } = await resolveWhatsAppVersion();
  const logger = createBaileysLogger();
  let lastActivity = Date.now();
  let opened = false;
  let codeRequested = false;

  await new Promise<void>((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(async () => {
      const idle = opened && Date.now() - lastActivity > IDLE_MS;
      if (idle || Date.now() - started > MAX_MS) {
        clearInterval(timer);
        await save();
        resolve();
      }
    }, 5_000);

    const connect = () => {
      const socket = makeWASocket({
        auth: state,
        logger,
        version,
        markOnlineOnConnect: false,
        syncFullHistory: true,
        shouldSyncHistoryMessage: () => true,
        shouldIgnoreJid: isJidStatusBroadcast,
      });
      socket.ev.on("creds.update", saveCreds);
      socket.ev.on("messaging-history.set", async (event) => {
        lastActivity = Date.now();
        for (const item of event.chats) if (item.id) chat(item.id).name ??= item.name ?? undefined;
        addContacts(event.contacts);
        addMessages(event.messages);
        console.log(JSON.stringify({ type: "history", syncType: event.syncType, progress: event.progress, chats: chats.size, contacts: contacts.size }));
        await save();
      });
      socket.ev.on("contacts.upsert", (list) => { lastActivity = Date.now(); addContacts(list); });
      socket.ev.on("contacts.update", (list) => addContacts(list.filter((item): item is typeof item & { id: string } => Boolean(item.id))));
      socket.ev.on("messages.upsert", ({ messages }) => { lastActivity = Date.now(); addMessages(messages); });
      socket.ev.on("connection.update", async ({ connection, lastDisconnect, qr }) => {
        if (qr && phoneNumber && !codeRequested && !state.creds.registered) {
          codeRequested = true;
          const code = await socket.requestPairingCode(normalizePairingPhoneNumber(phoneNumber));
          console.log(JSON.stringify({ type: "pairing_code", code }));
        }
        if (connection === "open") {
          opened = true;
          lastActivity = Date.now();
          console.log(JSON.stringify({ type: "connected" }));
        } else if (connection === "close") {
          const status = (lastDisconnect?.error as { output?: { statusCode?: number } } | undefined)?.output?.statusCode;
          if (status === DisconnectReason.loggedOut) {
            clearInterval(timer);
            reject(new Error("WhatsApp logged this session out."));
          } else {
            setTimeout(connect, 3_000);
          }
        }
      });
    };
    connect();
  });
  await saveCreds();
  console.log(JSON.stringify({ type: "saved", path: outputPath, chats: chats.size, contacts: contacts.size }));
  process.exit(0);
}

main().catch((error) => {
  console.error(JSON.stringify({ type: "error", message: error instanceof Error ? error.message : String(error) }));
  process.exit(1);
});
