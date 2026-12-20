import { jidNormalizedUser, proto, type BaileysEventMap, type WASocket, type WAMessageKey } from "@whiskeysockets/baileys";
import { actionSchema, type AgentAction } from "./actions";
import {
  downloadInboundMedia,
  findInboundMedia,
  messageParticipants,
  RECENT_MEDIA_LIMIT,
  rememberInboundMedia,
  toInboundMessage,
  type InboundMessage,
} from "./inbound";
import { toJid } from "./jid";
import type { RecentAccount } from "./recent-accounts";

export class MessageWaitTimeoutError extends Error {}

function key(action: { recipient: string; messageId: string; participant?: string }): WAMessageKey {
  const remoteJid = toJid(action.recipient);
  return {
    remoteJid,
    id: action.messageId,
    fromMe: true,
    participant: action.participant ? toJid(action.participant) : undefined,
  };
}

function messageResult(message: Awaited<ReturnType<WASocket["sendMessage"]>>) {
  return { messageId: message?.key.id ?? null, recipient: message?.key.remoteJid ?? null };
}

function waitForMessage(
  socket: WASocket,
  action: Extract<AgentAction, { action: "wait_for_message" }>,
): Promise<InboundMessage> {
  const recipient = toJid(action.from);
  const expectedParticipant = action.participant ? toJid(action.participant) : undefined;

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      socket.ev.off("messages.upsert", listener);
    };
    const listener = (event: BaileysEventMap["messages.upsert"]) => {
      if (event.type !== "notify") return;
      for (const message of event.messages) {
        if (message.key.fromMe || !message.key.id) continue;
        const chats = [message.key.remoteJid, message.key.remoteJidAlt].filter(Boolean);
        if (!chats.includes(recipient)) continue;
        const participants = messageParticipants(message);
        if (expectedParticipant && !participants.includes(expectedParticipant)) continue;

        cleanup();
        resolve(toInboundMessage(message, recipient, expectedParticipant ?? participants[0] ?? null));
        return;
      }
    };
    const timeout = setTimeout(() => {
      cleanup();
      reject(new MessageWaitTimeoutError("Timed out waiting for a new matching WhatsApp message."));
    }, (action.timeoutSeconds ?? 120) * 1_000);
    socket.ev.on("messages.upsert", listener);
  });
}

type SentMessage = ReturnType<typeof messageResult> & { delivered?: boolean };

/**
 * Watches for the recipient's delivery receipt on messages sent over this socket. A connection that
 * closes right after `sendMessage` resolves never learns whether the message arrived, and cannot
 * answer a recipient device that asks for the message again.
 */
function createDeliveryTracker(socket: WASocket, waitMs: number) {
  const { SERVER_ACK, DELIVERY_ACK } = proto.WebMessageInfo.Status;
  const statuses = new Map<string, number>();
  const waiters = new Map<string, () => void>();
  const deadline = Date.now() + waitMs;
  const ownJids = [socket.user?.id, socket.user?.lid].filter((jid) => jid !== undefined).map((jid) => jidNormalizedUser(jid));
  // The linked account's own phone answers with a "sender" receipt, which Baileys reports as SERVER_ACK.
  const requiredStatus = (recipient: string | null) => recipient && ownJids.includes(recipient) ? SERVER_ACK : DELIVERY_ACK;
  const mark = (id: string | null | undefined, status: number) => {
    if (!id) return;
    statuses.set(id, Math.max(status, statuses.get(id) ?? 0));
    waiters.get(id)?.();
  };
  const onUpdate = (updates: BaileysEventMap["messages.update"]) => {
    for (const { key: updated, update } of updates) mark(updated.id, update.status ?? 0);
  };
  const onReceipt = (receipts: BaileysEventMap["message-receipt.update"]) => {
    for (const { key: receipted, receipt } of receipts) {
      if (receipt.receiptTimestamp) mark(receipted.id, DELIVERY_ACK);
    }
  };
  socket.ev.on("messages.update", onUpdate);
  socket.ev.on("message-receipt.update", onReceipt);

  return {
    confirm({ messageId: id, recipient }: ReturnType<typeof messageResult>): Promise<boolean> {
      if (!id) return Promise.resolve(false);
      const reached = () => (statuses.get(id) ?? 0) >= requiredStatus(recipient);
      if (reached()) return Promise.resolve(true);
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          waiters.delete(id);
          resolve(false);
        }, Math.max(0, deadline - Date.now()));
        waiters.set(id, () => {
          if (!reached()) return;
          clearTimeout(timeout);
          waiters.delete(id);
          resolve(true);
        });
      });
    },
    dispose() {
      socket.ev.off("messages.update", onUpdate);
      socket.ev.off("message-receipt.update", onReceipt);
    },
  };
}

export async function executeAction(
  socket: WASocket,
  input: unknown,
  context: {
    recentAccounts?: RecentAccount[];
    /**
     * Keep each sent message open this long for the recipient's delivery receipt and report it as
     * `delivered`. Meant for a connection that closes after the action; leave unset on a long-lived socket.
     */
    deliveryWaitMs?: number;
  } = {},
): Promise<unknown> {
  const action: AgentAction = actionSchema.parse(input);
  const tracker = context.deliveryWaitMs ? createDeliveryTracker(socket, context.deliveryWaitMs) : undefined;
  const confirm = async (result: SentMessage): Promise<SentMessage> =>
    tracker ? { ...result, delivered: await tracker.confirm(result) } : result;

  try {
    return await performAction(socket, action, context, confirm);
  } finally {
    tracker?.dispose();
  }
}

async function performAction(
  socket: WASocket,
  action: AgentAction,
  context: { recentAccounts?: RecentAccount[] },
  confirm: (result: SentMessage) => Promise<SentMessage>,
): Promise<unknown> {
  const send = async (...sendArguments: Parameters<WASocket["sendMessage"]>) =>
    confirm(messageResult(await socket.sendMessage(...sendArguments)));

  switch (action.action) {
    case "send_text":
      return send(toJid(action.to), { text: action.text });
    case "send_image":
      return send(toJid(action.to), { image: { url: action.url }, caption: action.caption });
    case "send_document":
      return send(toJid(action.to), {
        document: action.data === undefined ? { url: action.url! } : Buffer.from(action.data, "base64"),
        fileName: action.fileName,
        mimetype: action.mimeType,
        caption: action.caption,
      });
    case "send_location":
      return send(toJid(action.to), { location: { degreesLatitude: action.latitude, degreesLongitude: action.longitude, name: action.name, address: action.address } });
    case "send_poll":
      return send(toJid(action.to), { poll: { name: action.question, values: action.options, selectableCount: action.selectableCount ?? 1 } });
    case "send_album": {
      const recipient = toJid(action.to);
      const expectedImageCount = action.items.filter((item) => item.type === "image").length;
      const expectedVideoCount = action.items.filter((item) => item.type === "video").length;
      const parent = await socket.sendMessage(recipient, {
        album: {
          ...(expectedImageCount ? { expectedImageCount } : {}),
          ...(expectedVideoCount ? { expectedVideoCount } : {}),
        },
      });
      if (!parent) throw new Error("WhatsApp did not create the album parent message.");
      const messages = [];
      for (const item of action.items) {
        const content = item.type === "image"
          ? { image: { url: item.url }, caption: item.caption, albumParentKey: parent.key }
          : { video: { url: item.url }, caption: item.caption, albumParentKey: parent.key };
        messages.push(messageResult(await socket.sendMessage(recipient, content)));
      }
      return {
        albumMessageId: parent.key.id ?? null,
        recipient: parent.key.remoteJid ?? null,
        messages: await Promise.all(messages.map(confirm)),
      };
    }
    case "reply_text":
      return send(
        toJid(action.recipient),
        { text: action.text },
        {
          quoted: {
            key: { ...key(action), fromMe: action.fromMe ?? false },
            message: { conversation: action.quotedText },
          },
        },
      );
    case "react":
      return messageResult(await socket.sendMessage(toJid(action.recipient), { react: { text: action.emoji, key: key(action) } }));
    case "edit_text":
      return messageResult(await socket.sendMessage(toJid(action.recipient), { text: action.text, edit: key(action) }));
    case "delete_message":
      return messageResult(await socket.sendMessage(toJid(action.recipient), { delete: key(action) }));
    case "mark_read":
      await socket.readMessages([key(action)]);
      return { ok: true };
    case "download_media": {
      rememberInboundMedia(socket);
      const message = findInboundMedia(socket, toJid(action.recipient), action.messageId);
      if (!message) {
        throw new Error(`No received media message ${action.messageId} from ${action.recipient} is known on this connection. download_media only reaches the last ${RECENT_MEDIA_LIMIT} media messages received while the connection was open.`);
      }
      return downloadInboundMedia(socket, message);
    }
    case "wait_for_message":
      rememberInboundMedia(socket);
      return waitForMessage(socket, action);
    case "get_profile": {
      const requestedJid = toJid(action.number);
      const registration = await socket.onWhatsApp(requestedJid).catch(() => undefined);
      const registeredAccount = registration?.[0];
      const exists = registration ? registeredAccount?.exists ?? false : null;
      const jid = registeredAccount?.jid ?? requestedJid;
      if (exists === false) {
        return { jid, exists, profilePictureUrl: null, bio: null, bioUpdatedAt: null, business: null };
      }

      const [pictureResult, statusResult, businessResult] = await Promise.allSettled([
        socket.profilePictureUrl(jid, "image"),
        socket.fetchStatus(jid),
        socket.getBusinessProfile(jid),
      ]);
      const profilePictureUrl = pictureResult.status === "fulfilled" ? pictureResult.value ?? null : null;
      const statusEntry = statusResult.status === "fulfilled" ? statusResult.value?.[0] : undefined;
      const status = statusEntry?.status as { status?: unknown; setAt?: unknown } | undefined;
      const business = businessResult.status === "fulfilled" ? businessResult.value : undefined;
      return {
        jid,
        exists,
        profilePictureUrl,
        bio: typeof status?.status === "string" && status.status ? status.status : null,
        bioUpdatedAt: status?.setAt instanceof Date ? status.setAt.toISOString() : null,
        business: business
          ? {
              address: business.address ?? null,
              description: business.description || null,
              websites: business.website ?? [],
              email: business.email ?? null,
              category: business.category ?? null,
              hours: business.business_hours ?? null,
            }
          : null,
      };
    }
    case "check_numbers": {
      const jids = [...new Set(action.numbers.map(toJid))];
      const registered = new Set((await socket.onWhatsApp(...jids) ?? []).filter((result) => result.exists).map((result) => result.jid));
      return action.numbers.map((number) => {
        const jid = toJid(number);
        return registered.has(jid) ? { number, onWhatsApp: true, jid } : { number, onWhatsApp: false, jid: null };
      });
    }
    case "list_recent_accounts":
      return (context.recentAccounts ?? []).slice(0, action.limit ?? 20);
    case "list_groups": {
      const groups = await socket.groupFetchAllParticipating();
      return Object.values(groups).map(({ id, subject, owner, size }) => ({ id, subject, owner, size }));
    }
    case "get_group": {
      const group = await socket.groupMetadata(toJid(action.group));
      return { id: group.id, subject: group.subject, owner: group.owner, size: group.size, participants: group.participants };
    }
    case "create_group": {
      const group = await socket.groupCreate(action.subject, action.participants.map(toJid));
      return { id: group.id, subject: group.subject };
    }
    case "update_group_subject":
      await socket.groupUpdateSubject(toJid(action.group), action.subject);
      return { ok: true };
    case "update_group_participants":
      return socket.groupParticipantsUpdate(toJid(action.group), action.participants.map(toJid), action.operation);
  }
}
