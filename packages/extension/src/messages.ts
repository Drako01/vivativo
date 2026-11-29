/** The languages a user can pick. "auto" follows the VS Code display language. */
export const LANGUAGES = ["auto", "es", "en", "pt-br"] as const;
export type Language = (typeof LANGUAGES)[number];

export function languageChoice(value: unknown): Language | undefined {
  return LANGUAGES.find((language) => language === value);
}

export type MessageArgument = string | number | boolean;

/**
 * Formats a message from a bundle, keyed by the English source text as VS Code
 * does. A missing entry reads in English.
 */
export function formatMessage(
  bundle: Readonly<Record<string, string>>,
  message: string,
  args: readonly MessageArgument[],
): string {
  return (bundle[message] ?? message).replace(
    /\{(\d+)\}/g,
    (placeholder, index: string) => String(args[Number(index)] ?? placeholder),
  );
}
