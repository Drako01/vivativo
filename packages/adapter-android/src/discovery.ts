import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
export async function sdkCandidates(root: string): Promise<string[]> {
  const candidates: string[] = [];
  try {
    const text = await readFile(
      join(root, "android", "local.properties"),
      "utf8",
    );
    const match = text.match(/^sdk\.dir\s*=\s*(.+)$/m);
    if (match?.[1])
      candidates.push(match[1].trim().replace(/\\([\\: ])/g, "$1"));
  } catch {
    /* optional file */
  }
  for (const path of [
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    process.platform === "win32"
      ? join(process.env.LOCALAPPDATA ?? homedir(), "Android", "Sdk")
      : join(homedir(), "Android", "Sdk"),
    join(homedir(), "Library", "Android", "sdk"),
  ])
    if (path) candidates.push(path);
  return [...new Set(candidates)];
}
export async function discoverSdk(root: string) {
  for (const sdk of await sdkCandidates(root)) {
    const exe = process.platform === "win32" ? ".exe" : "";
    const adb = join(sdk, "platform-tools", "adb" + exe),
      emulator = join(sdk, "emulator", "emulator" + exe);
    try {
      await access(adb);
      let hasEmulator = true;
      try {
        await access(emulator);
      } catch {
        hasEmulator = false;
      }
      return { sdk, adb, emulator: hasEmulator ? emulator : undefined };
    } catch {
      /* next candidate */
    }
  }
  return undefined;
}
export function parseAdbDevices(text: string) {
  return text.split(/\r?\n/).flatMap((line) => {
    const m = line
      .trim()
      .match(/^(\S+)\s+(device|offline|unauthorized|bootloader)(?:\s|$)/);
    if (!m?.[1] || !m[2]) return [];
    return [
      { serial: m[1], state: m[2], virtual: /^emulator-\d+$/.test(m[1]) },
    ];
  });
}
