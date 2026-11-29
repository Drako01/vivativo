import { test } from "node:test";
import assert from "node:assert/strict";
import {
  serviceCommand,
  serviceSchema,
} from "../packages/contracts/src/manifest";

test("the go block accepts only confined package paths", () => {
  for (const path of [".", "./cmd/server", "./cmd/api-v2"])
    assert.equal(
      serviceSchema.parse({ adapter: "go", go: { package: path } }).go?.package,
      path,
    );
  for (const path of [
    "..",
    "./../x",
    "./a/..",
    "cmd/server",
    "/abs",
    "-toolexec=x",
    "./...",
    "./a b",
  ])
    assert.equal(
      serviceSchema.safeParse({ adapter: "go", go: { package: path } }).success,
      false,
      path,
    );
});

test("the go block replaces exec and belongs to managed go services", () => {
  const go = { package: "." };
  for (const invalid of [
    { adapter: "go", go, exec: { file: "go" } },
    { adapter: "go", go, mode: "attach" },
    { adapter: "go", go, kind: "job" },
    { adapter: "command", go, exec: { file: "node" } },
  ])
    assert.equal(serviceSchema.safeParse(invalid).success, false);
});

test("approval tracks the toolchain command a go service runs", () => {
  const spec = serviceSchema.parse({ adapter: "go", go: { package: "." } });
  assert.deepEqual(serviceCommand(spec), {
    file: "go",
    args: ["build", "."],
  });
  // Exec-based Go services keep their reviewed command.
  const run = serviceSchema.parse({
    adapter: "go",
    exec: { file: "go", args: ["run", "."] },
  });
  assert.equal(serviceCommand(run), run.exec);
});
