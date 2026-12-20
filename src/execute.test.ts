import assert from "node:assert/strict";
import test from "node:test";
import type { WASocket } from "@whiskeysockets/baileys";
import { executeAction } from "./execute";

test("maps a simple LLM text action to Baileys", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async sendMessage(...args: unknown[]) {
      calls.push(args);
      return { key: { id: "message-1", remoteJid: String(args[0]) } };
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, {
    action: "send_text",
    to: "+972 50 123 4567",
    text: "Hello",
  });

  assert.deepEqual(calls, [["972501234567@s.whatsapp.net", { text: "Hello" }]]);
  assert.deepEqual(result, { messageId: "message-1", recipient: "972501234567@s.whatsapp.net" });
});

test("maps a text reply to Baileys quoted-message options", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async sendMessage(...args: unknown[]) {
      calls.push(args);
      return { key: { id: "reply-1", remoteJid: String(args[0]) } };
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, {
    action: "reply_text",
    recipient: "120363000000@g.us",
    messageId: "quoted-message-1",
    participant: "+1 (555) 123-4567",
    quotedText: "Original message",
    text: "Reply",
  });

  assert.deepEqual(calls, [[
    "120363000000@g.us",
    { text: "Reply" },
    {
      quoted: {
        key: {
          remoteJid: "120363000000@g.us",
          id: "quoted-message-1",
          fromMe: false,
          participant: "15551234567@s.whatsapp.net",
        },
        message: { conversation: "Original message" },
      },
    },
  ]]);
  assert.deepEqual(result, { messageId: "reply-1", recipient: "120363000000@g.us" });
});

test("sends image and video items as one WhatsApp album", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async sendMessage(...args: unknown[]) {
      calls.push(args);
      return { key: { id: `message-${calls.length}`, remoteJid: String(args[0]) } };
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, {
    action: "send_album",
    to: "+972 50 123 4567",
    items: [
      { type: "image", url: "https://example.com/one.jpg", caption: "One" },
      { type: "video", url: "https://example.com/two.mp4", caption: "Two" },
    ],
  });

  const parentKey = { id: "message-1", remoteJid: "972501234567@s.whatsapp.net" };
  assert.deepEqual(calls, [
    ["972501234567@s.whatsapp.net", { album: { expectedImageCount: 1, expectedVideoCount: 1 } }],
    ["972501234567@s.whatsapp.net", { image: { url: "https://example.com/one.jpg" }, caption: "One", albumParentKey: parentKey }],
    ["972501234567@s.whatsapp.net", { video: { url: "https://example.com/two.mp4" }, caption: "Two", albumParentKey: parentKey }],
  ]);
  assert.deepEqual(result, {
    albumMessageId: "message-1",
    recipient: "972501234567@s.whatsapp.net",
    messages: [
      { messageId: "message-2", recipient: "972501234567@s.whatsapp.net" },
      { messageId: "message-3", recipient: "972501234567@s.whatsapp.net" },
    ],
  });
});

test("waits for a new matching inbound message and returns reply context", async () => {
  type Upsert = Parameters<Parameters<WASocket["ev"]["on"]>[1]>[0];
  let listener: ((event: Upsert) => void) | undefined;
  const socket = {
    ev: {
      on(event: string, next: (event: Upsert) => void) {
        if (event === "messages.upsert") listener = next;
      },
      off(event: string, current: (event: Upsert) => void) {
        if (event === "messages.upsert" && listener === current) listener = undefined;
      },
    },
  } as unknown as WASocket;

  const waiting = executeAction(socket, {
    action: "wait_for_message",
    from: "120363000000@g.us",
    participant: "+1 (555) 123-4567",
    timeoutSeconds: 30,
  });
  listener?.({
    type: "append",
    messages: [{
      key: { id: "history-1", remoteJid: "120363000000@g.us", fromMe: false },
      message: { conversation: "Old history" },
    }],
  });
  listener?.({
    type: "notify",
    messages: [{
      key: { id: "own-1", remoteJid: "120363000000@g.us", fromMe: true },
      message: { conversation: "Own message" },
    }],
  });
  listener?.({
    type: "notify",
    messages: [{
      key: {
        id: "incoming-1",
        remoteJid: "120363000000@g.us",
        fromMe: false,
        participant: "15551234567@s.whatsapp.net",
      },
      messageTimestamp: 123,
      message: { extendedTextMessage: { text: "Incoming text" } },
    }],
  });

  assert.deepEqual(await waiting, {
    messageId: "incoming-1",
    recipient: "120363000000@g.us",
    participant: "15551234567@s.whatsapp.net",
    timestamp: 123,
    type: "text",
    text: "Incoming text",
    media: null,
    replyTo: {
      recipient: "120363000000@g.us",
      messageId: "incoming-1",
      participant: "15551234567@s.whatsapp.net",
      quotedText: "Incoming text",
    },
  });
  assert.equal(listener, undefined);
});

test("fetches available profile fields for one WhatsApp number", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async onWhatsApp(...args: unknown[]) {
      calls.push(["onWhatsApp", ...args]);
      return [{ jid: "15551234567@s.whatsapp.net", exists: true }];
    },
    async profilePictureUrl(...args: unknown[]) {
      calls.push(["profilePictureUrl", ...args]);
      return "https://pps.whatsapp.net/profile.jpg";
    },
    async fetchStatus(...args: unknown[]) {
      calls.push(["fetchStatus", ...args]);
      return [{ id: "15551234567@s.whatsapp.net", status: { status: "Available", setAt: new Date("2026-08-03T10:00:00.000Z") } }];
    },
    async getBusinessProfile(...args: unknown[]) {
      calls.push(["getBusinessProfile", ...args]);
      return {
        wid: "15551234567@s.whatsapp.net",
        address: "1 Main Street",
        description: "Example business",
        website: ["https://example.com"],
        email: "hello@example.com",
        category: "RETAIL",
        business_hours: { timezone: "Asia/Jerusalem", business_config: [] },
      };
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, { action: "get_profile", number: "+1 (555) 123-4567" });

  assert.deepEqual(calls, [
    ["onWhatsApp", "15551234567@s.whatsapp.net"],
    ["profilePictureUrl", "15551234567@s.whatsapp.net", "image"],
    ["fetchStatus", "15551234567@s.whatsapp.net"],
    ["getBusinessProfile", "15551234567@s.whatsapp.net"],
  ]);
  assert.deepEqual(result, {
    jid: "15551234567@s.whatsapp.net",
    exists: true,
    profilePictureUrl: "https://pps.whatsapp.net/profile.jpg",
    bio: "Available",
    bioUpdatedAt: "2026-08-03T10:00:00.000Z",
    business: {
      address: "1 Main Street",
      description: "Example business",
      websites: ["https://example.com"],
      email: "hello@example.com",
      category: "RETAIL",
      hours: { timezone: "Asia/Jerusalem", business_config: [] },
    },
  });
});

test("returns prefetched recent accounts with the requested limit", async () => {
  const result = await executeAction({} as WASocket, { action: "list_recent_accounts", limit: 1 }, {
    recentAccounts: [
      { jid: "15550000001@s.whatsapp.net", name: "Ada", type: "contact", lastActivityAt: 200, unreadCount: 1 },
      { jid: "120363000000@g.us", name: "Team", type: "group", lastActivityAt: 100, unreadCount: 0 },
    ],
  });
  assert.deepEqual(result, [
    { jid: "15550000001@s.whatsapp.net", name: "Ada", type: "contact", lastActivityAt: 200, unreadCount: 1 },
  ]);
});

test("maps group participant updates and normalizes phone numbers", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async groupParticipantsUpdate(...args: unknown[]) {
      calls.push(args);
      return [{ status: "200" }];
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, {
    action: "update_group_participants",
    group: "120363000000@g.us",
    participants: ["+1 (555) 123-4567"],
    operation: "add",
  });

  assert.deepEqual(calls, [["120363000000@g.us", ["15551234567@s.whatsapp.net"], "add"]]);
  assert.deepEqual(result, [{ status: "200" }]);
});

test("sends a document from inline data or a URL, never both", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async sendMessage(...args: unknown[]) {
      calls.push(args);
      return { key: { id: "document-1", remoteJid: String(args[0]) } };
    },
  } as unknown as WASocket;
  const base = { action: "send_document", to: "+15551234567", fileName: "invoice.pdf", mimeType: "application/pdf" };

  await executeAction(socket, { ...base, data: Buffer.from("%PDF-1.7").toString("base64") });
  await executeAction(socket, { ...base, url: "https://files.example.com/invoice.pdf" });
  assert.deepEqual((calls[0][1] as { document: Buffer }).document, Buffer.from("%PDF-1.7"));
  assert.deepEqual((calls[1][1] as { document: unknown }).document, { url: "https://files.example.com/invoice.pdf" });

  await assert.rejects(executeAction(socket, base), /exactly one of url or data/);
  await assert.rejects(executeAction(socket, { ...base, url: "https://files.example.com/a.pdf", data: "JVBERg==" }), /exactly one of url or data/);
  assert.equal(calls.length, 2);
});

test("includes media metadata when the awaited message carries a file", async () => {
  type Upsert = Parameters<Parameters<WASocket["ev"]["on"]>[1]>[0];
  let listener: ((event: Upsert) => void) | undefined;
  const socket = {
    ev: {
      on(event: string, next: (event: Upsert) => void) { if (event === "messages.upsert") listener = next; },
      off() { listener = undefined; },
    },
  } as unknown as WASocket;

  const waiting = executeAction(socket, { action: "wait_for_message", from: "+15551234567", timeoutSeconds: 30 });
  listener?.({
    type: "notify",
    messages: [{
      key: { id: "photo-1", remoteJid: "15551234567@s.whatsapp.net", fromMe: false },
      message: { imageMessage: { mimetype: "image/jpeg", fileLength: 4096, caption: "Receipt" } },
    }],
  });

  const result = await waiting as { type: string; text: string; media: unknown; replyTo: unknown };
  assert.equal(result.type, "image");
  assert.equal(result.text, "Receipt");
  assert.deepEqual(result.media, { kind: "image", mimetype: "image/jpeg", fileName: null, sizeBytes: 4096, caption: "Receipt" });
  assert.equal(result.replyTo, null);
});

test("download_media explains that only media received on this connection can be fetched", async () => {
  const socket = { ev: { on() {}, off() {} } } as unknown as WASocket;
  await assert.rejects(
    executeAction(socket, { action: "download_media", recipient: "+15551234567", messageId: "expired-or-unknown" }),
    /No received media message expired-or-unknown from \+15551234567 is known on this connection/,
  );
});

test("checks a batch of numbers in one WhatsApp lookup and keeps the caller's order", async () => {
  const calls: unknown[][] = [];
  const socket = {
    async onWhatsApp(...args: unknown[]) {
      calls.push(args);
      return [{ jid: "15550000002@s.whatsapp.net", exists: true }];
    },
  } as unknown as WASocket;

  const result = await executeAction(socket, {
    action: "check_numbers",
    numbers: ["+1 555 000 0001", "+1 (555) 000-0002", "15550000002@s.whatsapp.net"],
  });

  assert.deepEqual(calls, [["15550000001@s.whatsapp.net", "15550000002@s.whatsapp.net"]]);
  assert.deepEqual(result, [
    { number: "+1 555 000 0001", onWhatsApp: false, jid: null },
    { number: "+1 (555) 000-0002", onWhatsApp: true, jid: "15550000002@s.whatsapp.net" },
    { number: "15550000002@s.whatsapp.net", onWhatsApp: true, jid: "15550000002@s.whatsapp.net" },
  ]);
});

function socketWithEvents(messageId: string, user?: { id: string; lid?: string }) {
  const listeners = new Map<string, Set<(payload: unknown) => void>>();
  const socket = {
    user,
    ev: {
      on(event: string, listener: (payload: unknown) => void) {
        listeners.set(event, (listeners.get(event) ?? new Set()).add(listener));
      },
      off(event: string, listener: (payload: unknown) => void) {
        listeners.get(event)?.delete(listener);
      },
    },
    async sendMessage(jid: string) {
      return { key: { id: messageId, remoteJid: jid } };
    },
  } as unknown as WASocket;
  const emit = (event: string, payload: unknown) => {
    for (const listener of listeners.get(event) ?? []) listener(payload);
  };
  const listenerCount = () => [...listeners.values()].reduce((total, set) => total + set.size, 0);
  return { socket, emit, listenerCount };
}

test("reports a send as delivered once the recipient's receipt arrives", async () => {
  const { socket, emit, listenerCount } = socketWithEvents("message-1");
  const pending = executeAction(socket, { action: "send_text", to: "972501234567", text: "Hello" }, { deliveryWaitMs: 5_000 });
  setImmediate(() => {
    emit("messages.update", [{ key: { id: "message-1" }, update: { status: 2 } }]);
    emit("messages.update", [{ key: { id: "another-message" }, update: { status: 3 } }]);
    emit("messages.update", [{ key: { id: "message-1" }, update: { status: 3 } }]);
  });

  assert.deepEqual(await pending, { messageId: "message-1", recipient: "972501234567@s.whatsapp.net", delivered: true });
  assert.equal(listenerCount(), 0);
});

test("reports a group send as delivered on a member's delivery receipt", async () => {
  const { socket, emit } = socketWithEvents("group-message-1");
  const pending = executeAction(socket, { action: "send_text", to: "120363000000@g.us", text: "Hello" }, { deliveryWaitMs: 5_000 });
  setImmediate(() => {
    emit("message-receipt.update", [{ key: { id: "group-message-1" }, receipt: { userJid: "1@lid", receiptTimestamp: 1 } }]);
  });

  assert.deepEqual(await pending, { messageId: "group-message-1", recipient: "120363000000@g.us", delivered: true });
});

test("reports a send as not delivered when no receipt arrives in time", async () => {
  const { socket, emit, listenerCount } = socketWithEvents("message-1");
  const pending = executeAction(socket, { action: "send_text", to: "972501234567", text: "Hello" }, { deliveryWaitMs: 20 });
  setImmediate(() => emit("messages.update", [{ key: { id: "message-1" }, update: { status: 2 } }]));

  assert.deepEqual(await pending, { messageId: "message-1", recipient: "972501234567@s.whatsapp.net", delivered: false });
  assert.equal(listenerCount(), 0);
});

test("counts the own phone's acknowledgement as delivery for a message to the linked account itself", async () => {
  const { socket, emit } = socketWithEvents("self-message-1", { id: "972501234567:19@s.whatsapp.net" });
  const pending = executeAction(socket, { action: "send_text", to: "972501234567", text: "Note" }, { deliveryWaitMs: 5_000 });
  setImmediate(() => emit("messages.update", [{ key: { id: "self-message-1" }, update: { status: 2 } }]));

  assert.deepEqual(await pending, { messageId: "self-message-1", recipient: "972501234567@s.whatsapp.net", delivered: true });
});
