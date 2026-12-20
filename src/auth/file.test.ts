import { proto } from "@whiskeysockets/baileys";
import assert from "node:assert/strict";
import { access, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createFileAuthState } from "./file";
import { localStatePath } from "../local-files";

test("persists credentials and binary Signal keys with private permissions", async () => {
  const directory = await mkdtemp(join(tmpdir(), "baileys-agent-auth-"));
  const original = process.env.WA_STATE_DIR;
  process.env.WA_STATE_DIR = directory;
  try {
    const first = await createFileAuthState("test-account");
    first.state.creds.registered = true;
    await first.state.keys.set({ session: { contact: { nested: Buffer.from("signal-key") } as never } });
    await first.saveCreds();

    const second = await createFileAuthState("test-account");
    assert.equal(second.state.creds.registered, true);
    const restored = await second.state.keys.get("session", ["contact"]);
    assert.deepEqual((restored.contact as unknown as { nested: Buffer }).nested, Buffer.from("signal-key"));

    await second.state.keys.set({ session: { contact: null } });
    const third = await createFileAuthState("test-account");
    assert.deepEqual(await third.state.keys.get("session", ["contact"]), {});

    if (process.platform !== "win32") {
      assert.equal((await stat(directory)).mode & 0o777, 0o700);
      assert.equal((await stat(localStatePath("test-account", "auth.json"))).mode & 0o777, 0o600);
    }
  } finally {
    if (original === undefined) delete process.env.WA_STATE_DIR;
    else process.env.WA_STATE_DIR = original;
    await rm(directory, { recursive: true, force: true });
  }
});

test("clear removes the stored file and resets credentials", async () => {
  const directory = await mkdtemp(join(tmpdir(), "baileys-agent-auth-"));
  const original = process.env.WA_STATE_DIR;
  process.env.WA_STATE_DIR = directory;
  try {
    const handle = await createFileAuthState("test-account");
    handle.state.creds.registered = true;
    await handle.saveCreds();
    await handle.clear!();
    await assert.rejects(access(localStatePath("test-account", "auth.json")));
    assert.equal(handle.state.creds.registered, false);
    await handle.clear!();
  } finally {
    if (original === undefined) delete process.env.WA_STATE_DIR;
    else process.env.WA_STATE_DIR = original;
    await rm(directory, { recursive: true, force: true });
  }
});

test("restores app-state sync keys as bytes after a reload", async () => {
  const directory = await mkdtemp(join(tmpdir(), "baileys-agent-auth-"));
  const original = process.env.WA_STATE_DIR;
  process.env.WA_STATE_DIR = directory;
  try {
    const first = await createFileAuthState("test-account");
    const keyData = new Uint8Array(32).fill(7);
    await first.state.keys.set({ "app-state-sync-key": { id: proto.Message.AppStateSyncKeyData.create({ keyData }) } });

    const second = await createFileAuthState("test-account");
    const { id } = await second.state.keys.get("app-state-sync-key", ["id"]);
    assert.ok(id.keyData instanceof Uint8Array);
    assert.deepEqual([...id.keyData], [...keyData]);
  } finally {
    if (original === undefined) delete process.env.WA_STATE_DIR;
    else process.env.WA_STATE_DIR = original;
    await rm(directory, { recursive: true, force: true });
  }
});
