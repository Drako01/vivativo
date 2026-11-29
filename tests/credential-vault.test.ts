import { test } from "node:test";
import assert from "node:assert/strict";
import { CredentialVault } from "../packages/runtime/src/credential-vault";
import {
  credentialBinding,
  type CredentialBinding,
} from "../packages/contracts/src/credential";
import { serviceSchema } from "../packages/contracts/src/manifest";

function memory() {
  const secrets = new Map<string, string>();
  const state = new Map<string, unknown>();
  return {
    secrets,
    state,
    store: {
      get: async (key: string) => secrets.get(key),
      store: async (key: string, value: string) => {
        secrets.set(key, value);
      },
      delete: async (key: string) => {
        secrets.delete(key);
      },
    },
    index: {
      get: (key: string) => state.get(key),
      update: async (key: string, value: readonly string[]) => {
        state.set(key, [...value]);
      },
    },
  };
}

const binding: CredentialBinding = {
  engine: "postgresql",
  host: "127.0.0.1",
  port: 5432,
};
const credential = { username: "app-user", password: "synthetic-secret" };

test("credentials are isolated by workspace and absent from the index", async () => {
  const fake = memory();
  const first = new CredentialVault(fake.store, fake.index, "/work/first");
  const second = new CredentialVault(fake.store, fake.index, "/work/second");
  await first.save("db", binding, credential);
  assert.deepEqual(await first.load("db", binding), credential);
  assert.equal(await second.load("db", binding), undefined);
  assert.deepEqual(second.list(), []);
  assert.doesNotMatch(
    JSON.stringify([...fake.state]),
    /synthetic-secret|app-user|work\/first/,
  );
  assert.doesNotMatch(
    [...fake.secrets.keys()].join(),
    /work\/first|synthetic-secret/,
  );
});

test("a changed endpoint cannot receive a stored credential", async () => {
  const fake = memory();
  const vault = new CredentialVault(fake.store, fake.index, "/work");
  await vault.save("db", binding, credential);
  for (const changed of [
    { ...binding, port: 6000 },
    { ...binding, host: "::1" as const },
    { ...binding, engine: "mysql" as const },
  ])
    await assert.rejects(
      vault.load("db", changed),
      /credential-binding-mismatch/,
    );
});

test("invalid or corrupt values fail with fixed codes", async () => {
  const fake = memory();
  const vault = new CredentialVault(fake.store, fake.index, "/work");
  for (const value of [
    { username: "app", password: "" },
    { username: "app", password: "synthetic\nsecret" },
    { username: "a".repeat(257), password: "synthetic-secret" },
  ])
    await assert.rejects(vault.save("db", binding, value), {
      message: "credential-invalid",
    });
  await assert.rejects(
    vault.save("../db", binding, credential),
    /credential-service-invalid/,
  );
  assert.equal(fake.secrets.size, 0);
  await vault.save("db", binding, credential);
  const key = [...fake.secrets.keys()][0]!;
  for (const raw of ["synthetic-secret", '{"password":"synthetic-secret"}']) {
    fake.secrets.set(key, raw);
    await assert.rejects(vault.load("db", binding), {
      message: "credential-corrupt",
    });
  }
});

test("removal and workspace cleanup delete tracked secrets only", async () => {
  const fake = memory();
  const vault = new CredentialVault(fake.store, fake.index, "/work");
  const other = new CredentialVault(fake.store, fake.index, "/other");
  await other.save("db", binding, credential);
  for (const id of ["db", "cache", "audit"])
    await vault.save(id, binding, credential);
  assert.deepEqual(vault.list(), ["audit", "cache", "db"]);
  await vault.remove("cache");
  assert.deepEqual(vault.list(), ["audit", "db"]);
  await vault.clear();
  assert.deepEqual(vault.list(), []);
  assert.equal(fake.secrets.size, 1);
  assert.deepEqual(await other.load("db", binding), credential);
});

test("an interrupted secret write stays tracked and removable", async () => {
  const fake = memory();
  const vault = new CredentialVault(
    {
      ...fake.store,
      store: async () => {
        throw new Error("storage-unavailable");
      },
    },
    fake.index,
    "/work",
  );
  await assert.rejects(vault.save("db", binding, credential));
  assert.deepEqual(vault.list(), ["db"]);
  await vault.clear();
  assert.deepEqual(vault.list(), []);
});

test("only database services expose a credential binding", () => {
  const database = serviceSchema.parse({
    adapter: "database",
    databaseEngine: "postgresql",
    mode: "attach",
    health: { type: "tcp", port: 5432 },
  });
  assert.deepEqual(credentialBinding(database), binding);
  const command = serviceSchema.parse({
    adapter: "command",
    exec: { file: "node" },
  });
  assert.equal(credentialBinding(command), undefined);
});
