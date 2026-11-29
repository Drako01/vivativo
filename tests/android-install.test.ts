import { test } from "node:test";
import assert from "node:assert/strict";
import { installFailure } from "../packages/adapter-android/src/install";
import { findCrash } from "../packages/adapter-android/src/crash";

test("package manager rejections map to fixed codes", () => {
  for (const [output, code] of [
    ["Failure [INSTALL_FAILED_UPDATE_INCOMPATIBLE: x]", "signature-mismatch"],
    ["Failure [INSTALL_FAILED_VERSION_DOWNGRADE]", "downgrade"],
    ["Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]", "no-space"],
    ["Failure [INSTALL_FAILED_NO_MATCHING_ABIS]", "abi-mismatch"],
    ["Failure [INSTALL_FAILED_OLDER_SDK]", "sdk-mismatch"],
    ["Failure [INSTALL_PARSE_FAILED_NO_CERTIFICATES]", "unsigned"],
  ])
    assert.equal(installFailure(output!), "apk-install-" + code);
  assert.equal(installFailure("something else"), "apk-install-failed");
});

const entry = (time: number, pid: number, message: string) =>
  `         ${time}.123  ${pid}  ${pid} E AndroidRuntime: ${message}`;

test("only this application's crash after the launch is reported", () => {
  const output = [
    entry(90, 1, "FATAL EXCEPTION: main"),
    entry(90, 1, "Process: com.example.app, PID: 1"),
    entry(90, 1, "java.lang.Error: before the launch"),
    entry(120, 2, "FATAL EXCEPTION: main"),
    entry(120, 2, "Process: com.example.other, PID: 2"),
    entry(120, 2, "java.lang.Error: another app"),
    entry(130, 3, "FATAL EXCEPTION: worker"),
    entry(130, 3, "Process: com.example.app:sync, PID: 3"),
    entry(130, 3, "java.lang.IllegalStateException: token=abcdef123456"),
  ].join("\n");
  const crash = findCrash(output, "com.example.app", 100)!;
  assert.equal(crash.length, 3);
  assert.equal(crash[0], "FATAL EXCEPTION: worker");
  assert.ok(!crash.join().includes("abcdef123456"));
  assert.equal(findCrash(output, "com.example.app", 200), undefined);
  assert.equal(findCrash(output, "com.example", 0), undefined);
});
