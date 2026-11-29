// Opt-in acceptance against a real emulator. It creates a throwaway AVD inside
// a temporary ANDROID_AVD_HOME, boots it without a window and stops only that
// emulator. Existing AVDs are never touched and nothing is downloaded into the
// Android SDK. Requires an installed system image, the Android command-line
// tools, a JDK and VIVATIVO_SCRCPY_SERVER pointing to the pinned server.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  adbCommand,
  inventory,
  waitBoot,
} from "../../packages/adapter-android/src/adb";
import {
  avdManagerRunner,
  createAvd,
  discoverAvdManager,
  installedAvds,
} from "../../packages/adapter-android/src/avd-create";
import {
  discoverJdk,
  discoverSdk,
} from "../../packages/adapter-android/src/discovery";
import { installedSystemImages } from "../../packages/adapter-android/src/installed-images";
import {
  adbScreenshotDevice,
  saveScreenshotOnDevice,
} from "../../packages/adapter-android/src/screenshot";
import { assertPinnedServer } from "../../packages/device-bridge/src/scrcpy-pin";
import { runScrcpyVideo } from "../../packages/device-bridge/src/server-session";
import type { ControlSender } from "../../packages/device-bridge/src/video-reader";
import type { VideoEvent } from "../../packages/device-bridge/src/video-framing";
import { bundleSuite, vscodeLauncher } from "../extension-host/launch";
import { checkDeployment } from "./deployment";

const port = 5580;
const identity = { avd: "vivativo_acceptance", serial: "emulator-" + port };
const signal = AbortSignal.timeout(900000);

type Session = Extract<VideoEvent, { kind: "session" }>;

async function until(
  what: string,
  check: () => Promise<boolean>,
  attempts = 30,
) {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (await check()) return;
    await delay(500, undefined, { signal });
  }
  throw new Error("Timed out waiting for " + what);
}

async function main() {
  const serverPath = process.env.VIVATIVO_SCRCPY_SERVER;
  if (!serverPath) throw new Error("Set VIVATIVO_SCRCPY_SERVER");
  const server = await readFile(serverPath);
  assertPinnedServer(server);
  const sdk = await discoverSdk(process.cwd());
  const jdk = await discoverJdk(process.cwd());
  if (!sdk?.emulator || !jdk) throw new Error("Android SDK and JDK required");
  const manager = await discoverAvdManager(sdk.sdk);
  if (!manager) throw new Error("Android command-line tools required");
  const images = await installedSystemImages(sdk.sdk, signal);
  const wanted = process.env.VIVATIVO_ANDROID_IMAGE;
  const image = wanted
    ? images.find((item) => item.packageId === wanted)
    : images.at(-1);
  if (!image) throw new Error("No matching installed system image");
  if (
    (await inventory(sdk.adb, signal)).some((d) => d.serial === identity.serial)
  )
    throw new Error(identity.serial + " is already in use");

  const home = await mkdtemp(join(tmpdir(), "vivativo-avdhome-"));
  process.env.ANDROID_AVD_HOME = home;
  const shell = (...args: string[]) =>
    adbCommand(sdk.adb, ["-s", identity.serial, "shell", ...args], signal);
  const resumed = async () =>
    /ResumedActivity[^\n]*?\s([\w.]+\/[\w.$]+)/.exec(
      await shell("dumpsys", "activity", "activities"),
    )?.[1] ?? "";
  const screen = async () => {
    await shell("uiautomator", "dump", "/sdcard/vivativo-ui.xml");
    return shell("cat", "/sdcard/vivativo-ui.xml");
  };
  const openSettings = async () => {
    await shell("am", "force-stop", "com.android.settings");
    await shell("am", "start", "-W", "-a", "android.settings.SETTINGS");
    await delay(3000, undefined, { signal });
  };
  let child: ReturnType<typeof spawn> | undefined;
  try {
    await createAvd(
      {
        name: identity.avd,
        device: "pixel_7",
        image,
        run: avdManagerRunner(jdk.java, manager),
        installed: installedAvds(sdk.emulator),
        home,
      },
      signal,
    );
    console.log("ok AVD created from " + image.packageId);
    child = spawn(
      sdk.emulator,
      [
        "-avd",
        identity.avd,
        "-port",
        String(port),
        "-no-window",
        "-no-audio",
        "-no-snapshot",
        "-no-boot-anim",
      ],
      { stdio: "ignore" },
    );
    await waitBoot(sdk.adb, identity, 300000, signal);
    await delay(10000, undefined, { signal });
    console.log("ok emulator booted");

    const saved = await saveScreenshotOnDevice(
      adbScreenshotDevice(sdk.adb, identity),
      new Date(),
      signal,
    );
    console.log("ok screenshot saved " + saved.path);

    await checkDeployment(sdk, jdk, identity, signal);

    const stop = new AbortController();
    const sessions: Session[] = [];
    let ready!: (send: ControlSender) => void;
    const control = new Promise<ControlSender>((done) => (ready = done));
    const video = runScrcpyVideo(
      sdk.adb,
      identity,
      server,
      AbortSignal.any([signal, stop.signal]),
      async (event) => {
        if (event.kind === "session") sessions.push(event);
      },
      (send) => ready(send),
    );
    // Reported through the control race below or after stopping the session.
    video.catch(() => undefined);
    const send = await Promise.race([
      control,
      video.then(() => {
        throw new Error("video ended before control was ready");
      }),
    ]);
    const tap = async (x: number, y: number) => {
      // Coordinates are expressed on a 576x1280 portrait video.
      const frame = sessions.at(-1)!;
      const point = {
        x: Math.round((x / 576) * frame.width),
        y: Math.round((y / 1280) * frame.height),
      };
      await send({ action: "down", point, frame });
      await delay(80);
      await send({ action: "up", point, frame });
      await delay(2500, undefined, { signal });
    };
    await openSettings();
    await send({ key: "home" });
    await until("Home", async () => /launcher/i.test(await resumed()));
    console.log("ok control: Home key");
    await openSettings();
    await tap(220, 356);
    await until("settings search", async () =>
      /search|intelligence/i.test(await resumed()),
    );
    console.log("ok control: touch");
    for (const text of "wifi") {
      await send({ text });
      await delay(150);
    }
    await until("typed text", async () => /text="wifi"/i.test(await screen()));
    console.log("ok control: text");
    for (const text of " año@é") {
      await send({ text });
      await delay(150);
    }
    await until("accented text", async () =>
      /text="wifi año@é"/i.test(await screen()),
    );
    console.log("ok control: accented text");
    await openSettings();
    const top = await screen();
    const frame = sessions.at(-1)!;
    // A list that is still settling may ignore the first wheel event.
    await until("scroll", async () => {
      await send({
        scroll: { x: 0, y: -4 },
        point: {
          x: Math.round(frame.width / 2),
          y: Math.round(frame.height / 2),
        },
        frame,
      });
      await delay(1000, undefined, { signal });
      return (await screen()) !== top;
    });
    console.log("ok control: wheel scroll");
    await shell("settings", "put", "system", "accelerometer_rotation", "0");
    await openSettings();
    await shell("settings", "put", "system", "user_rotation", "1");
    await until("rotation", async () =>
      sessions.some((item) => item.width > item.height),
    );
    console.log("ok video: rotation starts a new session");
    await shell("settings", "put", "system", "user_rotation", "0");
    stop.abort();
    await video.catch((error: unknown) => {
      if (!stop.signal.aborted) throw error;
    });

    // Light quality limits the video the real server produces.
    const lightStop = new AbortController();
    let lightSize = 0;
    await runScrcpyVideo(
      sdk.adb,
      identity,
      server,
      AbortSignal.any([signal, lightStop.signal]),
      async (event) => {
        if (event.kind !== "session") return;
        lightSize = Math.max(event.width, event.height);
        lightStop.abort();
      },
      undefined,
      120,
      "light",
    ).catch((error: Error) => {
      // A cleanup failure must never be hidden by the intentional abort.
      if (
        !lightStop.signal.aborted ||
        error.message === "scrcpy-session-cleanup-unconfirmed"
      )
        throw error;
    });
    assert.ok(lightSize > 0 && lightSize <= 800, `light size ${lightSize}`);
    console.log("ok video: light quality is limited to " + lightSize + " px");

    await openSettings();
    let scrolling = true;
    const activity = (async () => {
      while (scrolling) {
        await shell("input", "swipe", "500", "1500", "500", "700", "300");
        await shell("input", "swipe", "500", "700", "500", "1500", "300");
        await delay(400);
      }
    })();
    activity.catch(() => undefined);
    const root = await mkdtemp(join(tmpdir(), "vivativo-host-"));
    try {
      const suite = await bundleSuite(
        "tests/android-emulator/live-suite.ts",
        "tests/android-emulator/dist/live-suite.js",
      );
      await (
        await vscodeLauncher()
      )(
        {
          folder: root,
          profile: join(root, "profile"),
          extensions: join(root, "extensions"),
          suite,
          args: ["--disable-workspace-trust"],
        },
        {
          VIVATIVO_SCRCPY_SERVER: resolve(serverPath),
          VIVATIVO_ADB: sdk.adb,
          VIVATIVO_AVD: identity.avd,
          VIVATIVO_SERIAL: identity.serial,
        },
      );
    } finally {
      scrolling = false;
      await activity.catch(() => undefined);
      await rm(root, { recursive: true, force: true, maxRetries: 10 }).catch(
        () => undefined,
      );
    }
    console.log("ok live view rendered inside VS Code");

    assert.equal(
      await adbCommand(sdk.adb, ["forward", "--list"], signal),
      "",
      "ADB forwards were left behind",
    );
    assert.ok(
      !(await shell("ls", "/data/local/tmp")).includes("vivativo-"),
      "server files were left behind",
    );
    console.log("ok no tunnels or server files left behind");
  } finally {
    if (child) {
      const exited = new Promise((done) => child!.once("exit", done));
      // The serial belongs to the emulator process spawned above.
      await adbCommand(
        sdk.adb,
        ["-s", identity.serial, "emu", "kill"],
        AbortSignal.timeout(15000),
      ).catch(() => child!.kill());
      if (child.exitCode === null)
        await Promise.race([exited, delay(30000, undefined, { ref: false })]);
    }
    await rm(home, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 1000,
    });
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
