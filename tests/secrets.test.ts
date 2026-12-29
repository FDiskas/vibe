import { describe, expect, test } from "bun:test";
import { createBackup, parseBackup, previewImport, toImportValues } from "@/features/backup/backup";
import { sanitizeSecrets } from "@/shared/sanitize";
import { asId, buildIdea } from "./builders";

describe("sanitizeSecrets", () => {
  test.each([
    ["Authorization: Bearer abc.def-123", "abc.def-123"],
    ['{"x-api-key":"my-private-value"}', "my-private-value"],
    ["Incorrect API key provided: sk-proj-abcdef123456", "sk-proj-abcdef123456"],
    [
      "GET https://host.test/v1?key=AIzaSyA1234567890123456789012 failed",
      "AIzaSyA1234567890123456789012",
    ],
    ["https://host.test/callback?code=oauth-code-1", "oauth-code-1"],
    ["https://user:pass@host.test/", "user:pass"],
    ["token=eyJhbGciOi.eyJzdWIi.c2lnbmF0dXJl", "eyJhbGciOi"],
  ])("hides the secret in %s", (text, secret) => {
    expect(sanitizeSecrets(text)).not.toContain(secret);
  });
  test("hides a known key in an unknown format", () => {
    expect(sanitizeSecrets("bad key: weird$key(1)", ["weird$key(1)"])).toBe("bad key: [paslėpta]");
  });
  test("keeps the real reason", () => {
    expect(sanitizeSecrets("429: You exceeded your current quota")).toBe(
      "429: You exceeded your current quota",
    );
  });
});

describe("backup", () => {
  const credential = {
    id: "c",
    provider: "openai",
    secret: "sk-labai-slaptas",
    createdAt: "x",
  };
  const idea = {
    ...buildIdea({ id: asId("AAAAAAAAAAAAAAAAAAAAAA") }),
    ownerId: "owner",
  };
  const backup = createBackup(
    new Map([
      ["idea", [idea]],
      ["credential", [credential]],
    ] as never),
    "2026-01-01T00:00:00.000Z",
  );

  test("never contains credentials or the owner id", () => {
    const text = JSON.stringify(backup);
    expect(text).not.toContain("sk-labai-slaptas");
    expect(text).not.toContain("credential");
    expect(text).not.toContain("owner");
  });
  test("returns the same content after parsing", () => {
    expect(parseBackup(JSON.stringify(backup))).toEqual(backup);
  });
  test("refuses other files", () => {
    expect(parseBackup("{}")).toBeNull();
    expect(parseBackup("ne json")).toBeNull();
  });
  test("keeps the original creation time", () => {
    expect(toImportValues("idea", backup.tables.idea![0]!)).toMatchObject({
      importedCreatedAt: "2026-01-01T10:00:00.000Z",
    });
  });
  test("counts new, replaced and invalid rows", () => {
    const row = backup.tables.idea![0]!;
    const changed = {
      ...backup,
      tables: { idea: [row, { ...row, status: "unknown" }] },
    };
    expect(previewImport(changed, new Map([["idea", new Set([row.id])]]))).toEqual([
      { table: "idea", added: 0, replaced: 1, invalid: 1 },
    ]);
  });
});
