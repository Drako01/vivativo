// Builds a tiny application with only the SDK build tools and the JDK, so the
// emulator suite needs neither Gradle nor any download.
import { execFile } from "node:child_process";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";

const execute = promisify(execFile);

export const TEST_APPLICATION = "ar.com.armotusitio.vivativo.probe";

export interface ApkTools {
  sdk: string;
  jdk: string;
}

export interface ApkOptions {
  /** Throws from `onCreate` to produce a real crash. */
  crash?: boolean;
  versionCode: number;
  /** Packages signed with different keys cannot replace each other. */
  keystore: string;
}

async function newest(folder: string) {
  const names = await readdir(folder);
  const last = names
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .at(-1);
  if (!last) throw new Error("Missing Android component in " + folder);
  return join(folder, last);
}

export async function buildTestApk(
  tools: ApkTools,
  root: string,
  options: ApkOptions,
) {
  const windows = process.platform === "win32";
  const build = await newest(join(tools.sdk, "build-tools"));
  const android = join(
    await newest(join(tools.sdk, "platforms")),
    "android.jar",
  );
  const java = (name: string) =>
    join(tools.jdk, "bin", name + (windows ? ".exe" : ""));
  const native = (name: string) => join(build, name + (windows ? ".exe" : ""));
  const run = (file: string, args: string[]) =>
    execute(file, args, { windowsHide: true, timeout: 120000 });

  const work = join(root, "work-" + options.versionCode);
  const source = join(work, "src");
  const classes = join(work, "classes");
  await mkdir(source, { recursive: true });
  await mkdir(classes, { recursive: true });
  const manifest = join(work, "AndroidManifest.xml");
  await writeFile(
    manifest,
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android"
  package="${TEST_APPLICATION}" android:versionCode="${options.versionCode}" android:versionName="1">
  <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="34" />
  <application android:label="Vivativo probe" android:debuggable="true">
    <activity android:name=".MainActivity" android:exported="true">
      <intent-filter>
        <action android:name="android.intent.action.MAIN" />
        <category android:name="android.intent.category.LAUNCHER" />
      </intent-filter>
    </activity>
  </application>
</manifest>`,
  );
  const activity = join(source, "MainActivity.java");
  await writeFile(
    activity,
    `package ${TEST_APPLICATION};
public class MainActivity extends android.app.Activity {
  @Override protected void onCreate(android.os.Bundle state) {
    super.onCreate(state);
    android.util.Log.i("VivativoProbe", "started version ${options.versionCode}");
    ${options.crash ? 'if (true) throw new IllegalStateException("probe crash password=hunter2");' : ""}
  }
}
`,
  );
  await run(java("javac"), [
    "--release",
    "11",
    "-classpath",
    android,
    "-d",
    classes,
    activity,
  ]);
  const compiled = join(
    classes,
    ...TEST_APPLICATION.split("."),
    "MainActivity.class",
  );
  // d8 ships as a script; its jar is run directly to avoid a shell.
  await run(java("java"), [
    "-classpath",
    join(build, "lib", "d8.jar"),
    "com.android.tools.r8.D8",
    "--lib",
    android,
    "--min-api",
    "26",
    "--output",
    work,
    compiled,
  ]);
  const unsigned = join(work, "unsigned.apk");
  await run(native("aapt2"), [
    "link",
    "-I",
    android,
    "--manifest",
    manifest,
    "-o",
    unsigned,
  ]);
  await run(java("jar"), ["-uf", unsigned, "-C", work, "classes.dex"]);
  const aligned = join(work, "aligned.apk");
  await run(native("zipalign"), ["-f", "4", unsigned, aligned]);
  const output = join(root, "app", "build", "outputs", "apk", "debug");
  await mkdir(output, { recursive: true });
  const apk = join(output, "app-debug.apk");
  await run(java("java"), [
    "-jar",
    join(build, "lib", "apksigner.jar"),
    "sign",
    "--ks",
    options.keystore,
    "--ks-pass",
    "pass:android",
    "--key-pass",
    "pass:android",
    "--out",
    apk,
    aligned,
  ]);
  await writeFile(
    join(output, "output-metadata.json"),
    JSON.stringify({
      applicationId: TEST_APPLICATION,
      variantName: "debug",
      elements: [{ outputFile: "app-debug.apk", filters: [] }],
    }),
  );
  return "app/build/outputs/apk/debug/output-metadata.json";
}

/** A throwaway signing key, valid only for the test packages. */
export async function createKeystore(jdk: string, path: string) {
  await execute(
    join(jdk, "bin", "keytool" + (process.platform === "win32" ? ".exe" : "")),
    [
      "-genkeypair",
      "-keystore",
      path,
      "-storepass",
      "android",
      "-keypass",
      "android",
      "-alias",
      "probe",
      "-keyalg",
      "RSA",
      "-keysize",
      "2048",
      "-validity",
      "1",
      "-dname",
      "CN=Vivativo probe",
    ],
    { windowsHide: true, timeout: 60000 },
  );
  return path;
}
