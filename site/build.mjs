// Generates the deployable website. Edit files in site/, then run
// `pnpm build:landing` (it runs on tsx to share the extension's icons); upload the contents of landing/ to the web root.
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import prettier from "prettier";
import home from "./pages/index.mjs";
import * as iconModule from "../packages/extension/src/control-panel-icons.ts";
import { textPages } from "./pages/legal.mjs";
import { page, LEGAL, SITE } from "./layout.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
// The extension compiles to CommonJS, which exposes it as a default export.
const icons = iconModule.default ?? iconModule;
// Brand assets keep a single source in assets/brand.
const BRAND = [
  "vivativo-mark.svg",
  "vivativo-logo-dark.svg",
  "vivativo-icon-128.png",
];

const notFound = {
  file: "404.html",
  html: page({
    file: "404.html",
    title: "Página no encontrada",
    description: "La página que buscás no existe.",
    index: false,
    body: `<section class="wrap prose center">
<h1>Esta página no existe</h1>
<p>El enlace puede estar mal escrito o la página cambió de lugar.</p>
<p><a class="button" href="/">Volver al inicio</a></p>
</section>`,
  }),
};

/** Files that change between releases while keeping their name. */
const VERSIONED = ["/assets/css/styles.css", "/assets/js/main.js"];

/**
 * Adds a content hash to those addresses. Browsers and the CDN keep them for a
 * day, so without it a new page could be shown with the previous styles.
 */
async function versionAssets(html, output) {
  for (const address of VERSIONED) {
    // Line endings differ between checkouts and must not change the hash.
    const content = (await readFile(join(output, address), "utf8")).replaceAll(
      "\r\n",
      "\n",
    );
    const hash = createHash("sha256").update(content).digest("hex");
    html = html.replaceAll(
      `"${address}"`,
      `"${address}?v=${hash.slice(0, 10)}"`,
    );
  }
  return html;
}

export async function buildLanding(output = join(root, "landing")) {
  const license = await readFile(join(root, "LICENSE"), "utf8");
  const pages = [home(icons), ...textPages(license), notFound];
  for (const [file] of LEGAL)
    if (!pages.some((entry) => entry.file === file))
      throw new Error("Missing legal page " + file);
  await mkdir(output, { recursive: true });
  for (const name of await readdir(output))
    await rm(join(output, name), { recursive: true, force: true });
  await cp(join(root, "site", "static"), output, { recursive: true });
  for (const name of BRAND)
    await cp(
      join(root, "assets", "brand", name),
      join(output, "assets", "img", name),
    );
  await cp(
    join(root, "assets", "screenshots", "es"),
    join(output, "assets", "img", "screens"),
    // The README shows the full running panel; the site uses a closer view.
    { recursive: true, filter: (source) => !source.endsWith("running.png") },
  );
  for (const { file, html } of pages)
    await writeFile(
      join(output, file),
      await prettier.format(await versionAssets(html, output), {
        parser: "html",
      }),
    );
  const indexed = pages
    .filter((entry) => entry.file !== "404.html")
    .map(
      (entry) =>
        `  <url><loc>${SITE.url}/${entry.file === "index.html" ? "" : entry.file}</loc></url>`,
    );
  await writeFile(
    join(output, "sitemap.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexed.join("\n")}
</urlset>
`,
  );
  await writeFile(
    join(output, "robots.txt"),
    `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`,
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await buildLanding();
