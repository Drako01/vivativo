import { LogBuffer } from "../../runtime/src/redact";

// `logcat -v epoch`: seconds, process, thread, level, tag and message.
const line = /^\s*(\d+)\.\d+\s+(\d+)\s+\d+\s+E\s+AndroidRuntime\s*:\s?(.*)$/;
const maxLines = 60;

/**
 * Finds the latest Java crash of an application in epoch-formatted crash
 * buffer output, ignoring anything logged before `since` (device seconds).
 */
export function findCrash(
  output: string,
  applicationId: string,
  since: number,
): string[] | undefined {
  const blocks = new Map<string, string[]>();
  let latest: string[] | undefined;
  for (const raw of output.split(/\r?\n/)) {
    const match = line.exec(raw);
    if (!match || Number(match[1]) < since) continue;
    const [, , pid, message] = match as unknown as string[];
    if (message!.startsWith("FATAL EXCEPTION")) {
      blocks.set(pid!, [message!]);
      continue;
    }
    const block = blocks.get(pid!);
    if (!block) continue;
    if (block.length < maxLines) block.push(message!);
    if (message!.startsWith("Process: ")) {
      const process = message!.slice(9).split(",")[0]!;
      if (process === applicationId || process.startsWith(applicationId + ":"))
        latest = block;
      else blocks.delete(pid!);
    }
  }
  if (!latest) return undefined;
  const safe = new LogBuffer();
  for (const message of latest) safe.append(message);
  return safe.snapshot();
}
