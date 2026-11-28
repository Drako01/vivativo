import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { readProperty } from "../packages/adapter-android/src/properties";
import {
  discoverJdk,
  discoverSdk,
} from "../packages/adapter-android/src/discovery";
import { parseAvdNames } from "../packages/adapter-android/src/avds";

test("decode escaped Windows properties without expanding environment", () => {
  const source = String.raw`sdk.dir=C\:\\Program Files\\Android\\Sdk`;
  assert.equal(
    readProperty(source, "sdk.dir"),
    String.raw`C:\Program Files\Android\Sdk`,
  );
  assert.equal(readProperty("sdk.dir=a\nsdk.dir=b", "sdk.dir"), undefined);
  assert.equal(readProperty("sdk.dir=${SDK}", "sdk.dir"), "${SDK}");
});

test("discover SDK and JDK from explicit paths containing spaces", async () => {
  const root = await mkdtemp(join(tmpdir(), "vivativo-toolchain-"));
  try {
    const sdk = join(root, "Android SDK");
    const jdk = join(root, "Java JDK");
    const suffix = process.platform === "win32" ? ".exe" : "";
    await mkdir(join(sdk, "platform-tools"), { recursive: true });
    await mkdir(join(jdk, "bin"), { recursive: true });
    await writeFile(join(sdk, "platform-tools", "adb" + suffix), "");
    await writeFile(join(jdk, "bin", "java" + suffix), "");
    await writeFile(join(jdk, "bin", "javac" + suffix), "");
    const found = await discoverSdk(root, { ANDROID_HOME: sdk });
    assert.equal(found?.sdk, await realpath(sdk));
    assert.equal(found?.emulator, undefined);
    assert.equal(
      (await discoverJdk(root, { JAVA_HOME: jdk }))?.home,
      await realpath(jdk),
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("AVD inventory discards malformed names and duplicates", () => {
  assert.deepEqual(
    parseAvdNames("Pixel_7\r\nMedium_Phone\nPixel_7\n--wipe-data\nfoo/bar\n"),
    ["Medium_Phone", "Pixel_7"],
  );
});
