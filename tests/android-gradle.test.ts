import { test } from "node:test";
import assert from "node:assert/strict";
import {
  chmod,
  mkdtemp,
  mkdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  prepareGradleBuild,
  runGradleBuild,
  validAssembleTask,
} from "../packages/adapter-android/src/gradle";

test("only explicit assemble tasks are accepted", () => {
  for (const task of [":app:assembleDebug", ":app:assembleDemoDebug"]) {
    assert.equal(validAssembleTask(task), true);
  }
  for (const task of ["clean", ":app:installDebug", "--init-script", ":a;id"]) {
    assert.equal(validAssembleTask(task), false);
  }
});

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "vivativo-gradle-"));
  const project = join(root, "android");
  const home = join(root, "fake jdk");
  const suffix = process.platform === "win32" ? ".exe" : "";
  await mkdir(join(project, "gradle", "wrapper"), { recursive: true });
  await mkdir(join(project, "app"));
  await mkdir(join(home, "bin"), { recursive: true });
  await writeFile(join(home, "bin", "java" + suffix), "");
  await writeFile(join(home, "bin", "javac" + suffix), "");
  await writeFile(join(project, "settings.gradle.kts"), 'include(":app")');
  await writeFile(join(project, "app", "build.gradle.kts"), "");
  await writeFile(
    join(project, "gradle", "wrapper", "gradle-wrapper.jar"),
    "fixture",
  );
  await writeFile(
    join(project, "gradle/wrapper/gradle-wrapper.properties"),
    "distributionUrl=fixture",
  );
  return { root, project, env: { JAVA_HOME: home } };
}

test("Gradle plan binds module and approved inputs", async () => {
  const { root, project, env } = await fixture();
  try {
    const plan = await prepareGradleBuild(
      root,
      "android",
      ":app:assembleDebug",
      env,
    );
    assert.equal(plan.cwd, await realpath(project));
    assert.equal(plan.args.at(-1), ":app:assembleDebug");
    assert.ok(plan.args.includes("--no-daemon"));
    assert.ok(plan.args.includes("--console=plain"));
    assert.match(plan.wrapperHash ?? "", /^[a-f0-9]{64}$/);
    const next = await prepareGradleBuild(
      root,
      "android",
      ":app:assembleDemoDebug",
      env,
    );
    assert.notEqual(next.digest, plan.digest);
    await writeFile(join(project, "app", "build.gradle.kts"), "// changed");
    const changed = await prepareGradleBuild(
      root,
      "android",
      ":app:assembleDebug",
      env,
    );
    assert.notEqual(changed.digest, plan.digest);
    await assert.rejects(
      prepareGradleBuild(root, "..", ":app:assembleDebug", env),
      /path-escape/,
    );
    if (process.platform !== "win32") {
      await assert.rejects(
        runGradleBuild(
          root,
          "android",
          ":app:assembleDebug",
          plan.digest,
          new AbortController().signal,
          () => assert.fail("unapproved execution"),
          env,
        ),
        /gradle-plan-changed/,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("missing wrapper and Windows execution fail closed", async () => {
  const { root, project, env } = await fixture();
  try {
    await rm(join(project, "gradle/wrapper/gradle-wrapper.jar"));
    await assert.rejects(
      prepareGradleBuild(root, "android", ":app:assembleDebug", env),
      { code: "ENOENT" },
    );
    if (process.platform === "win32") {
      await assert.rejects(
        runGradleBuild(
          root,
          "android",
          ":app:assembleDebug",
          "",
          new AbortController().signal,
          () => assert.fail("unsupported execution"),
          env,
        ),
        /windows-process-ownership-pending/,
      );
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test(
  "POSIX build runner streams output and checks exit status",
  { skip: process.platform === "win32" },
  async () => {
    const { root, env } = await fixture();
    try {
      const java = join(env.JAVA_HOME, "bin", "java");
      await writeFile(java, '#!/bin/sh\nprintf "build output\\n"\nexit 0\n');
      await chmod(java, 0o700);
      const plan = await prepareGradleBuild(
        root,
        "android",
        ":app:assembleDebug",
        env,
      );
      const output: string[] = [];
      await runGradleBuild(
        root,
        "android",
        ":app:assembleDebug",
        plan.digest,
        new AbortController().signal,
        (line) => output.push(line),
        env,
      );
      assert.match(output.join(""), /build output/);
      await writeFile(java, "#!/bin/sh\nexit 1\n");
      await assert.rejects(
        runGradleBuild(
          root,
          "android",
          ":app:assembleDebug",
          plan.digest,
          new AbortController().signal,
          () => {},
          env,
        ),
        /gradle-build-failed/,
      );
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  },
);
