import assert from "node:assert/strict";
import test from "node:test";
import { resolveWhatsAppVersion } from "./wa-version";

async function withFetch(fake: typeof fetch, run: () => Promise<void>) {
  const original = globalThis.fetch;
  globalThis.fetch = fake;
  try {
    await run();
  } finally {
    globalThis.fetch = original;
  }
}

test("uses the revision web.whatsapp.com serves", async () => {
  const requested: string[] = [];
  await withFetch((async (url: string) => {
    requested.push(String(url));
    return new Response('self.__x={"client_revision":1056658690}');
  }) as typeof fetch, async () => {
    const result = await resolveWhatsAppVersion();
    assert.deepEqual(result.version, [2, 3000, 1056658690]);
    assert.equal(result.isLatest, true);
  });
  assert.deepEqual(requested, ["https://web.whatsapp.com/sw.js"]);
});

test("falls back to the Baileys repo constant when the live lookup fails", async () => {
  await withFetch((async (url: string) => {
    if (String(url).includes("web.whatsapp.com")) throw new TypeError("offline");
    return new Response(["", "", "", "", "", "", "const version = [2, 3000, 1043857760]"].join("\n"));
  }) as typeof fetch, async () => {
    const result = await resolveWhatsAppVersion();
    assert.deepEqual(result.version, [2, 3000, 1043857760]);
    assert.equal(result.isLatest, true);
  });
});

test("reports the bundled fallback when every lookup fails", async () => {
  await withFetch((async () => {
    throw new TypeError("offline");
  }) as typeof fetch, async () => {
    const result = await resolveWhatsAppVersion();
    assert.equal(result.isLatest, false);
    assert.equal(result.version.length, 3);
  });
});
