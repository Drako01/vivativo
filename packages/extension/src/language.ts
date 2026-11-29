import * as vscode from "vscode";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  formatMessage,
  languageChoice,
  type Language,
  type MessageArgument,
} from "./messages";

/** Undefined while VS Code decides the language. */
let bundle: Record<string, string> | undefined;

/** The user setting. It is application scoped, so a workspace cannot set it. */
export function selectedLanguage(): Language {
  return (
    languageChoice(
      vscode.workspace.getConfiguration("vivativo").get("language"),
    ) ?? "auto"
  );
}

export function applyLanguage(extensionPath: string): void {
  const language = selectedLanguage();
  if (language === "auto") bundle = undefined;
  else if (language === "en") bundle = {};
  else
    bundle = JSON.parse(
      readFileSync(
        join(extensionPath, "l10n", `bundle.l10n.${language}.json`),
        "utf8",
      ),
    ) as Record<string, string>;
}

export function saveLanguage(language: Language): Thenable<void> {
  return vscode.workspace
    .getConfiguration("vivativo")
    .update("language", language, vscode.ConfigurationTarget.Global);
}

/** Translates in the language the user picked for Vivativo. */
export function t(message: string, ...args: MessageArgument[]): string {
  return bundle
    ? formatMessage(bundle, message, args)
    : vscode.l10n.t(message, ...args);
}
