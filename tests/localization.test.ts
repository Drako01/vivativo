import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  PANEL_ACTIONS,
  TOGGLE_ACTIONS,
} from "../packages/extension/src/control-panel-model";
import {
  formatMessage,
  languageChoice,
} from "../packages/extension/src/messages";

const folder = "packages/extension";
const json = async (name: string): Promise<Record<string, string>> =>
  JSON.parse(await readFile(join(folder, name), "utf8"));

async function sources() {
  const files = await readdir(join(folder, "src"));
  return Promise.all(
    files.map(async (name) => ({
      name,
      text: await readFile(join(folder, "src", name), "utf8"),
    })),
  );
}

const placeholders = (text: string) =>
  [...text.matchAll(/\{\d+\}/g)].map((match) => match[0]).sort();

test("every runtime message is translated with the same placeholders", async () => {
  const used = new Set<string>();
  for (const { text } of await sources())
    for (const match of text.matchAll(/\bt\(\s*("(?:[^"\\]|\\.)*")/g))
      used.add(JSON.parse(match[1]!));
  assert.ok(used.size > 100);
  for (const locale of ["es", "pt-br"]) {
    const bundle = await json(`l10n/bundle.l10n.${locale}.json`);
    assert.deepEqual(
      [...used].filter((key) => !bundle[key]),
      [],
      locale + " is missing messages",
    );
    for (const [key, value] of Object.entries(bundle))
      assert.deepEqual(
        placeholders(value),
        placeholders(key),
        `${locale}: ${key}`,
      );
  }
});

test("messages go through the language the user picked", async () => {
  // Calling VS Code directly would ignore the Vivativo language setting.
  assert.deepEqual(
    (await sources())
      .filter(
        ({ name, text }) => name !== "language.ts" && /l10n\.t\(/.test(text),
      )
      .map(({ name }) => name),
    [],
  );
});

test("a picked language formats like VS Code and falls back to English", () => {
  const bundle = { "{0} of {1}": "{1} de {0}" };
  assert.equal(formatMessage(bundle, "{0} of {1}", ["a", 2]), "2 de a");
  assert.equal(formatMessage({}, "Ready {0}", [1]), "Ready 1");
  assert.equal(formatMessage({}, "Keep {1}", ["only one"]), "Keep {1}");
  assert.equal(languageChoice("es"), "es");
  for (const value of ["fr", "", undefined, 1, "__proto__"])
    assert.equal(languageChoice(value), undefined);
});

test("dialogs and pickers contain no untranslated text", async () => {
  // Examples of identifiers are the same in every language.
  const examples = new Set(["com.example.app", "core/ui,feature/login"]);
  const found: string[] = [];
  for (const { name, text } of await sources())
    for (const pattern of [
      /show(?:Warning|Information|Error)Message\(\s*"([^"]+)"/g,
      /(?:placeHolder|prompt|title|openLabel): "([^"]+)"/g,
    ])
      for (const match of text.matchAll(pattern))
        if (!examples.has(match[1]!)) found.push(`${name}: ${match[1]}`);
  assert.deepEqual(found, []);
});

test("manifest contributions are translated in every language", async () => {
  const manifest = await readFile(join(folder, "package.json"), "utf8");
  const keys = [...manifest.matchAll(/"%([\w.]+)%"/g)].map((m) => m[1]!);
  assert.ok(keys.length > 20);
  const base = Object.keys(await json("package.nls.json")).sort();
  for (const locale of ["es", "pt-br"])
    assert.deepEqual(
      Object.keys(await json(`package.nls.${locale}.json`)).sort(),
      base,
      locale,
    );
  assert.deepEqual(
    keys.filter((key) => !base.includes(key)),
    [],
  );
});

test("a command is called the same as its panel button in every language", async () => {
  const labels = await readFile(
    join(folder, "src", "control-panel-labels.ts"),
    "utf8",
  );
  const actions = labels.slice(
    labels.indexOf("    actions: {"),
    labels.indexOf("    toggled: {"),
  );
  const names = [...actions.matchAll(/(\w+): action\(\s*t\("([^"]+)"\)/g)];
  assert.equal(names.length, PANEL_ACTIONS.length);
  // A switch has one command for both directions, so it names both.
  const switches = new Set<string>(TOGGLE_ACTIONS);
  for (const locale of ["", ".es", ".pt-br"]) {
    const titles = await json(`package.nls${locale}.json`);
    const bundle = locale
      ? await json(`l10n/bundle.l10n${locale}.json`)
      : undefined;
    for (const [, action, name] of names)
      if (!switches.has(action!))
        assert.equal(
          titles["command." + action],
          bundle?.[name!] ?? name,
          `${locale || "en"}: ${action}`,
        );
  }
});
