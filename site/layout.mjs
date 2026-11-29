// Shared page shell: the header, footer and metadata are written only here.
export const SITE = {
  url: "https://vivativo.armotusitio.com.ar",
  name: "Vivativo",
  author: "Alejandro Daniel Di Stefano",
  company: "ArmoTuSitio",
  companyUrl: "https://armotusitio.com.ar",
  repository: "https://github.com/Drako01/vivativo",
  marketplace:
    "https://marketplace.visualstudio.com/items?itemName=armotusitio.vivativo",
  openVsx: "https://open-vsx.org/extension/armotusitio/vivativo",
  /** Date of the last change to the legal texts. */
  updated: "29 de noviembre de 2026",
};

export const NAVIGATION = [
  ["index.html#pantallas", "Capturas"],
  ["index.html#funciones", "Funciones"],
  ["index.html#como-funciona", "Cómo funciona"],
  ["index.html#estado", "Estado"],
  ["seguridad.html", "Seguridad"],
  ["soporte.html", "Soporte"],
];

export const LEGAL = [
  ["privacidad.html", "Privacidad"],
  ["terminos.html", "Términos de uso"],
  ["cookies.html", "Cookies"],
  ["aviso-legal.html", "Aviso legal"],
  ["licencia.html", "Licencia MIT"],
];

const links = (items, current) =>
  items
    .map(
      ([href, label]) =>
        `<li><a href="/${href === "index.html" ? "" : href}"${href === current ? ' aria-current="page"' : ""}>${label}</a></li>`,
    )
    .join("\n");

export function page({ file, title, description, body, index = true }) {
  const canonical = `${SITE.url}/${file === "index.html" ? "" : file}`;
  const fullTitle = file === "index.html" ? title : `${title} · ${SITE.name}`;
  return `<!doctype html>
<html lang="es-AR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fullTitle}</title>
<meta name="description" content="${description}">
${index ? `<link rel="canonical" href="${canonical}">` : '<meta name="robots" content="noindex">'}
<meta name="theme-color" content="#102A2A">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${SITE.name}">
<meta property="og:title" content="${fullTitle}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE.url}/assets/img/og.png">
<meta property="og:locale" content="es_AR">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/img/vivativo-mark.svg" type="image/svg+xml">
<link rel="icon" href="/assets/img/vivativo-icon-128.png" type="image/png" sizes="128x128">
<link rel="apple-touch-icon" href="/assets/img/vivativo-icon-128.png">
<link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/assets/css/styles.css">
<script src="/assets/js/main.js" defer></script>
</head>
<body>
<a class="skip" href="#contenido">Saltar al contenido</a>
<header class="site-header">
<div class="wrap bar">
<a class="brand" href="/" aria-label="Vivativo, ir al inicio"><img src="/assets/img/vivativo-logo-dark.svg" alt="Vivativo" width="152" height="36"></a>
<button class="menu-button" type="button" aria-expanded="false" aria-controls="menu" hidden>Menú</button>
<nav id="menu" aria-label="Principal">
<ul>
${links(NAVIGATION, file)}
<li><a class="button button-small" href="${SITE.repository}" rel="noopener">GitHub</a></li>
</ul>
</nav>
</div>
</header>
<main id="contenido">
${body}
</main>
<footer class="site-footer">
<div class="wrap columns">
<div>
<img src="/assets/img/vivativo-logo-dark.svg" alt="Vivativo" width="152" height="36">
<p>One workspace. Every service. Live.</p>
<p>Desarrollado por ${SITE.author} / <a href="${SITE.companyUrl}" rel="noopener">${SITE.company}</a>.</p>
</div>
<nav aria-label="Legales">
<h2>Legales</h2>
<ul>
${links(LEGAL, file)}
</ul>
</nav>
<nav aria-label="Proyecto">
<h2>Proyecto</h2>
<ul>
<li><a href="${SITE.repository}" rel="noopener">Código fuente</a></li>
<li><a href="${SITE.repository}/blob/main/CHANGELOG.md" rel="noopener">Cambios</a></li>
<li><a href="/seguridad.html">Seguridad</a></li>
<li><a href="/soporte.html">Soporte</a></li>
</ul>
</nav>
</div>
<div class="wrap fine">
<p>© <span data-year>2026</span> ${SITE.author}. Vivativo es software libre bajo licencia MIT.</p>
<p>Android es una marca de Google LLC. Visual Studio Code es una marca de Microsoft Corporation. Vivativo es un proyecto independiente, sin afiliación ni respaldo de esas empresas.</p>
</div>
</footer>
</body>
</html>
`;
}

/** Layout of the text pages. */
export function document({ file, title, description, content }) {
  return page({
    file,
    title,
    description,
    body: `<article class="wrap prose">
<h1>${title}</h1>
<p class="updated">Última actualización: ${SITE.updated}.</p>
${content}
</article>`,
  });
}

/** The two stores, as the install buttons of every page that offers them. */
export const INSTALL_BUTTONS = `<a class="button" href="${SITE.marketplace}" rel="noopener">Instalar desde el Marketplace</a>
<a class="button button-ghost" href="${SITE.openVsx}" rel="noopener">Instalar desde Open VSX</a>`;
