export type FrameVerdict =
  | { embeddable: true; url: string }
  | {
      embeddable: false;
      reason: "refuses-framing" | "unreachable" | "leaves-origin";
    };

/**
 * Whether the response headers let a page from another origin frame this one.
 * A Webview is always another origin, so any restriction means "no".
 */
export function allowsFraming(headers: Headers): boolean {
  if (headers.has("x-frame-options")) return false;
  const policies = headers.get("content-security-policy");
  if (!policies) return true;
  return policies
    .split(/[,;]/)
    .map((directive) => directive.trim().split(/\s+/))
    .filter(([name]) => name?.toLowerCase() === "frame-ancestors")
    .every((parts) => parts.slice(1).includes("*"));
}

/**
 * Inspects an approved loopback URL before embedding it. Redirects are followed
 * only within the same origin.
 */
export async function inspectFrameTarget(
  url: string,
  signal: AbortSignal,
  request: typeof fetch = fetch,
): Promise<FrameVerdict> {
  const origin = new URL(url).origin;
  let current = url;
  const bounded = AbortSignal.any([signal, AbortSignal.timeout(5000)]);
  try {
    for (let hop = 0; hop < 5; hop++) {
      const response = await request(current, {
        redirect: "manual",
        signal: bounded,
      });
      await response.body?.cancel();
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        const next = new URL(location, current);
        if (next.origin !== origin)
          return { embeddable: false, reason: "leaves-origin" };
        current = next.href;
        continue;
      }
      return allowsFraming(response.headers)
        ? { embeddable: true, url: current }
        : { embeddable: false, reason: "refuses-framing" };
    }
    return { embeddable: false, reason: "leaves-origin" };
  } catch {
    signal.throwIfAborted();
    return { embeddable: false, reason: "unreachable" };
  }
}
