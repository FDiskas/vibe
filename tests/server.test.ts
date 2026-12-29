import { describe, expect, test } from "bun:test";
import {
  buildPairingLink,
  createPairingCode,
  decryptPayload,
  derivePairingId,
  encryptPayload,
  readPairingCode,
} from "@/features/pairing/pairing-crypto";
import { loadConfig } from "@/server/config";
import { createPairingStore } from "@/server/pairing-store";
import { createSecurityHeaders } from "@/server/security-headers";
import { PAIRING_TTL_MS } from "@/shared/limits";

describe("pairing", () => {
  const payload = { mnemonic: "vienas du trys" };

  test("the link is short and gives the code back", () => {
    const code = createPairingCode();
    const link = buildPairingLink("https://a.lt", code);
    expect(link.length).toBeLessThan(40);
    expect(readPairingCode(link)).toBe(code);
    expect(readPairingCode(new URL(link).hash)).toBe(code);
    expect(readPairingCode("https://a.lt/#p=trumpas")).toBeNull();
  });
  test("only the code opens the payload", async () => {
    const code = createPairingCode();
    const ciphertext = await encryptPayload(code, payload);
    expect(ciphertext).not.toContain("vienas");
    expect(await derivePairingId(code)).not.toContain(code);
    expect(await decryptPayload(code, ciphertext)).toEqual(payload);
    expect(decryptPayload(createPairingCode(), ciphertext)).rejects.toThrow();
  });
  test("the server gives a code out once", () => {
    const store = createPairingStore();
    expect(store.put("id", "text")).toBe(true);
    expect(store.take("id")).toBe("text");
    expect(store.take("id")).toBeNull();
  });
  test("a code expires", () => {
    let now = 0;
    const store = createPairingStore(() => now);
    store.put("id", "text");
    now = PAIRING_TTL_MS;
    expect(store.take("id")).toBeNull();
  });
});

describe("loadConfig", () => {
  test("changes an https relay address to a secure socket", () => {
    expect(loadConfig({ EVOLU_RELAY_URL: "https://relay.a.lt" }).relayUrl).toBe(
      "wss://relay.a.lt/",
    );
  });
  test("works without any variable", () => {
    expect(loadConfig({})).toMatchObject({
      relayUrl: null,
      port: 3000,
    });
  });
  test("explains a wrong value", () => {
    expect(() => loadConfig({ EVOLU_RELAY_URL: "relay" })).toThrow("ws://");
  });
});

test("the page may call AI providers and the relay, but runs only its own code", () => {
  const policy = createSecurityHeaders({ port: 1, relayUrl: "wss://relay.a.lt/" })[
    "content-security-policy"
  ]!;
  expect(policy).toContain("connect-src 'self' https: http://localhost:*");
  expect(policy).toContain(" wss:;");
  expect(policy).toContain("script-src 'self' 'wasm-unsafe-eval';");
});

test("a new relay address does not change the policy that caches keep with the sync worker", () => {
  const before = createSecurityHeaders({ port: 1, relayUrl: "wss://relay.a.lt:4000/" });
  const after = createSecurityHeaders({ port: 1, relayUrl: "wss://relay.a.lt/" });
  expect(after).toEqual(before);
});

test("the page may call a local relay without encryption", () => {
  const headers = createSecurityHeaders({ port: 1, relayUrl: "ws://localhost:4000/" });
  expect(headers["content-security-policy"]).toContain(" wss: ws://localhost:4000;");
});
