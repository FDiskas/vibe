/** Gives the build a new id before any module reads it. */
process.env.VIBE_BUILD_ID ??= `${Date.now().toString(36)}${crypto.randomUUID().slice(0, 8)}`;
await import("./build");
