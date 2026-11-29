import * as vscode from "vscode";
import {
  credentialBinding,
  databaseCredentialSchema,
  type CredentialBinding,
} from "../../contracts/src/credential";
import type { Manifest } from "../../contracts/src/manifest";
import type { CredentialVault } from "../../runtime/src/credential-vault";

export interface CredentialWorkspace {
  vault: CredentialVault;
  /** Reloads the workspace manifest from disk. */
  manifest(): Promise<Manifest>;
  trusted(): void;
}

function databases(manifest: Manifest): Map<string, CredentialBinding> {
  return new Map(
    Object.entries(manifest.services).flatMap(([id, spec]) => {
      const binding = credentialBinding(spec);
      return binding ? [[id, binding] as const] : [];
    }),
  );
}

function field(
  name: keyof typeof databaseCredentialSchema.shape,
  prompt: string,
  password = false,
) {
  return vscode.window.showInputBox({
    prompt,
    password,
    ignoreFocusOut: true,
    validateInput: (value) =>
      databaseCredentialSchema.shape[name].safeParse(value).success
        ? undefined
        : vscode.l10n.t("Enter a valid value without control characters"),
  });
}

async function save(workspace: CredentialWorkspace): Promise<void> {
  const available = databases(await workspace.manifest());
  if (!available.size) {
    void vscode.window.showInformationMessage(
      vscode.l10n.t("The manifest declares no database services"),
    );
    return;
  }
  const stored = new Set(workspace.vault.list());
  const picked = await vscode.window.showQuickPick(
    [...available].map(([id, binding]) => ({
      label: id,
      description: `${binding.engine} · ${binding.host}:${binding.port}`,
      detail: stored.has(id)
        ? vscode.l10n.t("Credential stored; saving replaces it")
        : vscode.l10n.t("No credential stored"),
      binding,
    })),
    { placeHolder: vscode.l10n.t("Select a database service") },
  );
  if (!picked) return;
  const username = await field(
    "username",
    vscode.l10n.t(
      "User name for {0} (leave empty if the engine does not use one)",
      picked.description,
    ),
  );
  if (username === undefined) return;
  const password = await field(
    "password",
    vscode.l10n.t("Password for {0}", picked.description),
    true,
  );
  if (password === undefined) return;
  const database = await field(
    "database",
    vscode.l10n.t("Database name (optional)"),
  );
  if (database === undefined) return;
  workspace.trusted();
  // The endpoint shown to the user must still be the declared one.
  const current = databases(await workspace.manifest()).get(picked.label);
  if (JSON.stringify(current) !== JSON.stringify(picked.binding))
    throw new Error("credential-binding-mismatch");
  await workspace.vault.save(picked.label, picked.binding, {
    username,
    password,
    ...(database ? { database } : {}),
  });
  void vscode.window.showInformationMessage(
    vscode.l10n.t("Credential saved in VS Code Secret Storage"),
  );
}

async function confirmRemoval(message: string): Promise<boolean> {
  const accept = vscode.l10n.t("Remove");
  return (
    (await vscode.window.showWarningMessage(
      message,
      { modal: true },
      accept,
    )) === accept
  );
}

async function removeOne(workspace: CredentialWorkspace): Promise<void> {
  const service = await vscode.window.showQuickPick(workspace.vault.list(), {
    placeHolder: vscode.l10n.t("Select a stored credential"),
  });
  if (
    service &&
    (await confirmRemoval(
      vscode.l10n.t("Remove the stored credential for {0}?", service),
    ))
  )
    await workspace.vault.remove(service);
}

async function removeAll(workspace: CredentialWorkspace): Promise<void> {
  if (
    await confirmRemoval(
      vscode.l10n.t("Remove every stored credential for this workspace?"),
    )
  )
    await workspace.vault.clear();
}

export async function manageDatabaseCredentials(
  workspace: CredentialWorkspace,
): Promise<void> {
  // Removal never depends on a readable manifest.
  const actions = [
    { label: vscode.l10n.t("Save or replace a credential"), run: save },
    ...(workspace.vault.list().length
      ? [
          { label: vscode.l10n.t("Remove one credential"), run: removeOne },
          {
            label: vscode.l10n.t("Remove all workspace credentials"),
            run: removeAll,
          },
        ]
      : []),
  ];
  const action = await vscode.window.showQuickPick(actions, {
    placeHolder: vscode.l10n.t("Manage database credentials"),
  });
  await action?.run(workspace);
}
