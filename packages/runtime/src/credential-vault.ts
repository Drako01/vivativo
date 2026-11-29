import { createHash } from "node:crypto";
import { z } from "zod";
import {
  credentialBindingSchema,
  databaseCredentialSchema,
  type CredentialBinding,
  type DatabaseCredential,
} from "../../contracts/src/credential";
import { serviceIdPattern } from "../../contracts/src/manifest";

/** Structurally satisfied by vscode.SecretStorage. */
export interface SecretStore {
  get(key: string): PromiseLike<string | undefined>;
  store(key: string, value: string): PromiseLike<void>;
  delete(key: string): PromiseLike<void>;
}

/** Non-secret key/value state, structurally satisfied by vscode.Memento. */
export interface IndexStore {
  get(key: string): unknown;
  update(key: string, value: readonly string[]): PromiseLike<void>;
}

const record = z
  .object({
    version: z.literal(1),
    binding: credentialBindingSchema,
    credential: databaseCredentialSchema,
  })
  .strict();

/**
 * Database credentials scoped to one canonical workspace root. Validation errors
 * are fixed codes so stored or typed values never reach logs.
 */
export class CredentialVault {
  private readonly prefix: string;

  constructor(
    private readonly secrets: SecretStore,
    private readonly index: IndexStore,
    canonicalRoot: string,
  ) {
    const scope = createHash("sha256").update(canonicalRoot).digest("hex");
    this.prefix = `vivativo.credential.v1.${scope}`;
  }

  private key(service: string): string {
    if (!serviceIdPattern.test(service))
      throw new Error("credential-service-invalid");
    return `${this.prefix}.${service}`;
  }

  /** Names of services that may hold a secret; never contains values. */
  list(): string[] {
    const value = this.index.get(this.prefix);
    if (!Array.isArray(value)) return [];
    return value.filter(
      (item): item is string =>
        typeof item === "string" && serviceIdPattern.test(item),
    );
  }

  async save(
    service: string,
    binding: CredentialBinding,
    credential: DatabaseCredential,
  ): Promise<void> {
    const key = this.key(service);
    const parsed = record.safeParse({ version: 1, binding, credential });
    if (!parsed.success) throw new Error("credential-invalid");
    // Track first: an interrupted write must stay removable.
    await this.index.update(
      this.prefix,
      [...new Set([...this.list(), service])].sort(),
    );
    await this.secrets.store(key, JSON.stringify(parsed.data));
  }

  /** Fails closed when the manifest endpoint no longer matches the approval. */
  async load(
    service: string,
    binding: CredentialBinding,
  ): Promise<DatabaseCredential | undefined> {
    const raw = await this.secrets.get(this.key(service));
    if (raw === undefined) return;
    let value: unknown;
    try {
      value = JSON.parse(raw);
    } catch {
      throw new Error("credential-corrupt");
    }
    const parsed = record.safeParse(value);
    if (!parsed.success) throw new Error("credential-corrupt");
    const saved = parsed.data.binding;
    if (
      saved.engine !== binding.engine ||
      saved.host !== binding.host ||
      saved.port !== binding.port
    )
      throw new Error("credential-binding-mismatch");
    return parsed.data.credential;
  }

  /** Stored passwords, for removing them from exported text. Never log these. */
  async passwords(): Promise<string[]> {
    const values: string[] = [];
    for (const service of this.list()) {
      const raw = await this.secrets.get(this.key(service));
      if (raw === undefined) continue;
      try {
        const parsed = record.safeParse(JSON.parse(raw));
        if (parsed.success) values.push(parsed.data.credential.password);
      } catch {
        // A corrupt entry holds no usable password.
      }
    }
    return values;
  }

  async remove(service: string): Promise<void> {
    await this.secrets.delete(this.key(service));
    await this.index.update(
      this.prefix,
      this.list().filter((item) => item !== service),
    );
  }

  /** Removes every tracked secret, including services no longer declared. */
  async clear(): Promise<void> {
    for (const service of this.list()) await this.remove(service);
  }
}
