// Static, heuristic reading of Android Gradle modules. Gradle is never run, so
// the results are candidates for the developer to confirm.

export interface AndroidModule {
  /** Literal application ID, when the script declares one. */
  applicationId?: string;
  /** Candidate variant names, such as `debug` or `freeStaging`. */
  variants: string[];
}

const comments = /\/\*[\s\S]*?\*\/|(?<![:"'])\/\/[^\n]*/g;
// Direct plugin IDs and the usual version catalog aliases.
const application =
  /com\.android\.application|alias\(\s*libs\.plugins\.[A-Za-z0-9.]*[Aa]ndroid[A-Za-z0-9.]*[Aa]pplication\s*\)/;

/** The body of `name { ... }`, matching braces. */
function block(script: string, name: string): string | undefined {
  const start = new RegExp(`(?:^|[^\\w.])${name}\\s*\\{`).exec(script);
  if (!start) return;
  const open = start.index + start[0].length;
  let depth = 1;
  for (let index = open; index < script.length; index++) {
    if (script[index] === "{") depth++;
    else if (script[index] === "}" && --depth === 0)
      return script.slice(open, index);
  }
}

/** Names declared directly in a container block, in either Gradle dialect. */
function declared(body: string): string[] {
  const names: string[] = [];
  let depth = 0;
  const entry =
    /(?:(?:create|register|getByName|named)\(\s*["']([A-Za-z]\w*)["']\s*\)|([A-Za-z]\w*))\s*\{|\{|\}/g;
  for (const match of body.matchAll(entry)) {
    if (match[0] === "}") depth--;
    else {
      if (depth === 0 && match[0] !== "{") names.push(match[1] ?? match[2]!);
      depth++;
    }
  }
  return names;
}

const capitalize = (value: string) => value[0]!.toUpperCase() + value.slice(1);

export function androidModule(script: string): AndroidModule | undefined {
  const code = script.replace(comments, "");
  if (
    !application.test(code) ||
    /apply\s+false/.test(
      code.split("\n").find((line) => application.test(line)) ?? "",
    )
  )
    return;
  const android = block(code, "android") ?? "";
  const types = [
    ...new Set([
      "debug",
      "release",
      ...declared(block(android, "buildTypes") ?? ""),
    ]),
  ];
  // With several dimensions Gradle combines flavors in an order that cannot be
  // read reliably, so flavored candidates are offered only for one dimension.
  const dimensions = /flavorDimensions[^\n]*,/.test(android);
  const flavors = dimensions
    ? []
    : declared(block(android, "productFlavors") ?? "").slice(0, 16);
  const variants = flavors.length
    ? flavors.flatMap((flavor) =>
        types.map((type) => flavor + capitalize(type)),
      )
    : types;
  return {
    applicationId: /applicationId\s*=?\s*["']([\w.]+)["']/.exec(android)?.[1],
    variants: variants.slice(0, 32),
  };
}

/** `app/build.gradle.kts` in a Gradle project is the module `:app`. */
export function assembleTask(module: string, variant: string): string {
  const path = module
    .replaceAll("\\", "/")
    .split("/")
    .filter((part) => part && part !== ".");
  return [...path.map((part) => ":" + part), ":assemble" + capitalize(variant)]
    .join("")
    .replace(/^(?!:)/, ":");
}
