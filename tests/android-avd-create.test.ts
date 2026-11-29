import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  assertAvdNameFree,
  avdHome,
  createAvd,
  discoverAvdManager,
  parseDeviceProfiles,
} from "../packages/adapter-android/src/avd-create";

async function temporary(run: (root: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "vivativo-avd-"));
  try {
    await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("the newest command-line tools are chosen, preferring latest", () =>
  temporary(async (sdk) => {
    assert.equal(await discoverAvdManager(sdk), undefined);
    const install = async (version: string) => {
      const lib = join(sdk, "cmdline-tools", version, "lib");
      await mkdir(lib, { recursive: true });
      await writeFile(join(lib, "avdmanager-classpath.jar"), "jar");
    };
    await install("9.0");
    await install("12.0");
    await mkdir(join(sdk, "cmdline-tools", "13.0"), { recursive: true });
    assert.match((await discoverAvdManager(sdk))!.toolsDir, /12\.0$/);
    await install("latest");
    assert.match((await discoverAvdManager(sdk))!.toolsDir, /latest$/);
  }));

test("the AVD folder follows the Android environment variables", () => {
  assert.equal(avdHome({ ANDROID_AVD_HOME: "/custom" }), "/custom");
  assert.equal(avdHome({ ANDROID_USER_HOME: "/user" }), join("/user", "avd"));
});

test("device profiles keep identifiers and drop other output", () => {
  assert.deepEqual(
    parseDeviceProfiles(
      "pixel_7\r\nNexus 5X\n7in WSVGA (Tablet)\n[=====] 100% Computing\n\n",
    ),
    ["pixel_7", "Nexus 5X", "7in WSVGA (Tablet)"],
  );
});

test("a name used by any AVD file is never reused", () =>
  temporary(async (home) => {
    await assert.rejects(
      assertAvdNameFree("../escape", [], home),
      /invalid-avd-name/,
    );
    await assert.rejects(
      assertAvdNameFree("pixel", ["Pixel"], home),
      /avd-already-exists/,
    );
    await mkdir(join(home, "orphan.avd"));
    await writeFile(join(home, "stale.ini"), "");
    for (const name of ["orphan", "stale"])
      await assert.rejects(
        assertAvdNameFree(name, [], home),
        /avd-already-exists/,
      );
    await assertAvdNameFree("fresh", [], home);
  }));

test("creation never forces and must be confirmed by the inventory", () =>
  temporary(async (home) => {
    const calls: string[][] = [];
    const names: string[] = [];
    const options = {
      name: "fresh",
      device: "pixel_7",
      image: { packageId: "system-images;android-36;google_apis;x86_64" },
      home,
      installed: async () => [...names],
      run: async (args: string[]) => {
        calls.push(args);
        return "";
      },
    };
    const signal = new AbortController().signal;
    await assert.rejects(createAvd(options, signal), /avd-creation-unverified/);
    await createAvd(
      {
        ...options,
        run: async (args) => {
          names.push("fresh");
          return options.run(args);
        },
      },
      signal,
    );
    assert.deepEqual(calls.at(-1), [
      "create",
      "avd",
      "-n",
      "fresh",
      "-k",
      options.image.packageId,
      "-d",
      "pixel_7",
    ]);
    assert.ok(calls.every((args) => !args.includes("--force")));
    await assert.rejects(createAvd(options, signal), /avd-already-exists/);
    await assert.rejects(
      createAvd({ ...options, name: "other", device: "--force" }, signal),
      /invalid-device-profile/,
    );
    assert.equal(calls.length, 2);
  }));
