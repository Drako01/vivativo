import { createHash } from "node:crypto";

export const SCRCPY_PIN = {
  version: "5.0.1",
  sourceCommit: "a60891aea193d92e7e5c3942700eca63f9d19a5f",
  serverBytes: 733930,
  serverSha256:
    "764eb6f79811d5211fe9df341120882ba9994c7a61b897d7bf3fb662e53bc536",
  release: "https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1",
  license: "Apache-2.0",
} as const;

export function assertPinnedServer(bytes: Uint8Array): void {
  if (bytes.byteLength !== SCRCPY_PIN.serverBytes)
    throw new Error("scrcpy-server-integrity-mismatch");
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== SCRCPY_PIN.serverSha256)
    throw new Error("scrcpy-server-integrity-mismatch");
}
