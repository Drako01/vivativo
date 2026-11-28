import { realpath, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { homedir } from "node:os";
import { localProperty } from "./properties";

function localAbsolute(path: string | undefined): path is string {
  if (!path || !isAbsolute(path)) return false;
  return !path.startsWith("\\\\") && !path.startsWith("//");
}

async function tool(path: string): Promise<string | undefined> {
  try {
    const resolved = await realpath(path);
    return (await stat(resolved)).isFile() ? resolved : undefined;
  } catch {
    return undefined;
  }
}

export async function sdkCandidates(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<string[]> {
  const candidates = [
    await localProperty(root, "android/local.properties", "sdk.dir"),
    await localProperty(root, "local.properties", "sdk.dir"),
    env.ANDROID_HOME,
    env.ANDROID_SDK_ROOT,
    process.platform === "win32"
      ? join(env.LOCALAPPDATA ?? homedir(), "Android", "Sdk")
      : join(homedir(), "Android", "Sdk"),
    join(homedir(), "Library", "Android", "sdk"),
  ];
  return [...new Set(candidates.filter(localAbsolute))];
}

export async function discoverSdk(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const suffix = process.platform === "win32" ? ".exe" : "";
  for (const candidate of await sdkCandidates(root, env)) {
    const adb = await tool(join(candidate, "platform-tools", "adb" + suffix));
    if (!adb) continue;
    const sdk = await realpath(candidate);
    const emulator = await tool(join(sdk, "emulator", "emulator" + suffix));
    return { sdk, adb, emulator };
  }
  return undefined;
}

export async function discoverJdk(
  root: string,
  env: NodeJS.ProcessEnv = process.env,
) {
  const suffix = process.platform === "win32" ? ".exe" : "";
  const candidates = [
    await localProperty(
      root,
      "android/gradle.properties",
      "org.gradle.java.home",
    ),
    await localProperty(root, "gradle.properties", "org.gradle.java.home"),
    env.JAVA_HOME,
    env.JDK_HOME,
    process.platform === "win32" && env.ProgramFiles
      ? join(env.ProgramFiles, "Android", "Android Studio", "jbr")
      : undefined,
    process.platform === "darwin"
      ? "/Applications/Android Studio.app/Contents/jbr/Contents/Home"
      : undefined,
    process.platform === "linux" ? "/opt/android-studio/jbr" : undefined,
  ];
  for (const candidate of candidates.filter(localAbsolute)) {
    const java = await tool(join(candidate, "bin", "java" + suffix));
    const javac = await tool(join(candidate, "bin", "javac" + suffix));
    if (java && javac) return { home: await realpath(candidate), java, javac };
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
