import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import {
  allowsFraming,
  inspectFrameTarget,
} from "../packages/runtime/src/frame-policy";
import {
  webPreviewHtml,
  webPreviewMessage,
} from "../packages/extension/src/web-preview-html";

test("any framing restriction means the page is not embedded", () => {
  const allows = (headers: Record<string, string>) =>
    allowsFraming(new Headers(headers));
  assert.equal(allows({}), true);
  assert.equal(
    allows({ "content-security-policy": "default-src 'self'" }),
    true,
  );
  assert.equal(
    allows({ "content-security-policy": "frame-ancestors *" }),
    true,
  );
  assert.equal(allows({ "x-frame-options": "SAMEORIGIN" }), false);
  for (const policy of [
    "frame-ancestors 'none'",
    "default-src 'self'; Frame-Ancestors 'self'",
    "default-src 'self', frame-ancestors http://a.test",
  ])
    assert.equal(allows({ "content-security-policy": policy }), false, policy);
});

test("targets are inspected without leaving their origin", async () => {
  const server = createServer((request, response) => {
    const routes: Record<string, [number, Record<string, string>]> = {
      "/ok": [200, {}],
      "/moved": [302, { location: "/ok" }],
      "/away": [302, { location: "http://example.test/" }],
      "/loop": [302, { location: "/loop" }],
      "/denied": [200, { "x-frame-options": "DENY" }],
    };
    const [status, headers] = routes[request.url!] ?? [404, {}];
    response.writeHead(status, headers).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const signal = new AbortController().signal;
  const inspect = (path: string) => inspectFrameTarget(base + path, signal);
  try {
    assert.deepEqual(await inspect("/moved"), {
      embeddable: true,
      url: base + "/ok",
    });
    for (const [path, reason] of [
      ["/away", "leaves-origin"],
      ["/loop", "leaves-origin"],
      ["/denied", "refuses-framing"],
    ])
      assert.deepEqual(await inspect(path!), { embeddable: false, reason });
  } finally {
    server.close();
    server.closeAllConnections();
  }
  assert.deepEqual(await inspect("/ok"), {
    embeddable: false,
    reason: "unreachable",
  });
});

test("the preview frames only its origin and validates messages", () => {
  const labels = { reload: "r", browser: "b", hint: "h", frame: '"><script>' };
  const html = webPreviewHtml(
    "a".repeat(32),
    'http://localhost:3000/app?x="><img>',
    labels,
  );
  assert.ok(
    html.includes("default-src 'none'; frame-src http://localhost:3000;"),
  );
  assert.ok(!html.includes('"><img>') && !html.includes('"><script>'));
  assert.equal(webPreviewMessage({ kind: "open-browser" }), "open-browser");
  for (const value of [
    null,
    { kind: "open-browser", url: "http://evil.test" },
    { kind: "run" },
  ])
    assert.equal(webPreviewMessage(value), undefined);
});
