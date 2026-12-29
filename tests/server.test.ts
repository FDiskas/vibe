import { describe, expect, test } from "bun:test";
import {
  buildPairingLink,
  createPairingCode,
  decryptPayload,
  derivePairingId,
  encryptPayload,
  readPairingCode,
} from "@/features/pairing/pairing-crypto";
import { assertAllowedEndpoint } from "@/server/ai/endpoint-guard";
import { loadConfig } from "@/server/config";
import { createPairingStore } from "@/server/pairing-store";
import { PAIRING_TTL_MS } from "@/shared/limits";

describe("pairing", () => {
  const payload = { mnemonic: "vienas du trys", accessToken: "raktas" };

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

describe("custom endpoint", () => {
  test.each([
    "http://127.0.0.1:1234",
    "http://169.254.169.254/latest",
    "http://[::1]/",
    "file:///etc/passwd",
  ])("blocks %s", (url) => {
    expect(assertAllowedEndpoint(url, false)).rejects.toThrow();
  });
  test("allows a private address when the owner turned it on", () => {
    expect(assertAllowedEndpoint("http://127.0.0.1:1234", true)).resolves.toBeUndefined();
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
      accessToken: null,
      port: 3000,
    });
  });
  test("explains a wrong value", () => {
    expect(() => loadConfig({ EVOLU_RELAY_URL: "relay" })).toThrow("ws://");
  });
});
