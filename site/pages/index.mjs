import { page, SITE } from "../layout.mjs";

/**
 * The home page. Its areas and icons mirror the Control Panel; the icons come
 * from the extension so both always match.
 */
export default function home({ ACTION_ICONS, TAB_ICONS }) {
  const icon = (path) =>
    `<svg class="icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true" focusable="false"><path d="${path}"/></svg>`;
  const chip = (path) => `<span class="chip">${icon(path)}</span>`;

  const AREAS = [
    {
      title: "Proyecto",
      icon: TAB_ICONS.project,
      lead: "Tu backend, tu web y tus contenedores arrancan en orden y se detienen sin tocar nada ajeno.",
      items: [
        [
          ACTION_ICONS.start,
          "Arranque con dependencias",
          "Levanta cada servicio cuando el anterior está realmente listo y, si uno se cae, puede reintentarlo con un límite.",
        ],
        [
          ACTION_ICONS.toggleReload,
          "Recarga automática",
          "Al guardar, reinicia solo lo afectado. En servicios Go, si la compilación falla, sigue corriendo la versión anterior.",
        ],
        [
          ACTION_ICONS.web,
          "Vista web y registros",
          "Mirá tu sitio dentro de VS Code y leé lo que imprime cada servicio, en orden.",
        ],
      ],
    },
    {
      title: "Android",
      icon: TAB_ICONS.android,
      lead: "Del emulador a la app funcionando, en el orden en que trabajás.",
      items: [
        [
          ACTION_ICONS.createAvd,
          "Emuladores",
          "Creá y encendé emuladores sin sobrescribir los que ya tenés.",
        ],
        [
          ACTION_ICONS.deployAndroid,
          "Compilar, instalar y abrir",
          "Si Android rechaza la instalación o la app se cierra al abrir, ves el motivo y la traza.",
        ],
        [
          ACTION_ICONS.androidLiveView,
          "Pantalla en vivo",
          "Mirá y tocá el emulador en una pestaña del editor. Experimental, con el servidor oficial de scrcpy que vos elegís.",
        ],
      ],
    },
    {
      title: "Bases de datos",
      icon: TAB_ICONS.data,
      lead: "Conexiones locales que se comprueban de verdad, sin modificar tus datos.",
      items: [
        [
          ACTION_ICONS.inspectDatabase,
          "Comprobación autenticada",
          "PostgreSQL, MySQL, MariaDB, MongoDB, Redis y Valkey se dan por listas cuando la conexión responde. SQL Server está incluido y sin verificar contra un servidor real.",
        ],
        [
          ACTION_ICONS.review,
          "Estructura en solo lectura",
          "Ves los nombres de tablas y colecciones, también de SQLite. No lee ningún registro.",
        ],
        [
          ACTION_ICONS.databaseCredentials,
          "Contraseñas protegidas",
          "Se guardan en el almacén seguro de VS Code.",
        ],
      ],
    },
    {
      title: "Ayuda",
      icon: TAB_ICONS.help,
      lead: "Cuando algo falla, sabés qué pasó y qué hacer.",
      items: [
        [
          ACTION_ICONS.doctor,
          "Revisión de tu computadora",
          "Comprueba tus herramientas de Android y explica cómo arreglar cada problema.",
        ],
        [
          ACTION_ICONS.exportDiagnostics,
          "Informe para compartir",
          "Oculta contraseñas y claves, y queda sin guardar para que lo revises antes.",
        ],
        [
          ACTION_ICONS.serviceLogs,
          "Errores que se entienden",
          "Cada error explica la causa y el paso siguiente, con un código para reportarlo.",
        ],
      ],
    },
  ];

  const areas = AREAS.map(
    (area) => `<li class="area">
<div class="area-head">${chip(area.icon)}<h3>${area.title}</h3></div>
<p class="area-lead">${area.lead}</p>
<ul class="features">
${area.items.map(([path, title, text]) => `<li>${icon(path)}<div><h4>${title}</h4><p>${text}</p></div></li>`).join("\n")}
</ul>
</li>`,
  ).join("\n");

  const STEPS = [
    [
      "Configurar",
      "Vivativo reconoce tu proyecto sin ejecutar nada y propone un borrador. Vos lo revisás y lo guardás.",
    ],
    [
      "Iniciar",
      "Ves cada comando antes de aprobarlo. Si algo relevante cambia, vuelve a pedir tu aprobación.",
    ],
    [
      "En marcha",
      "Los servicios corren en orden, la recarga actúa sobre lo que cambiaste y detener cierra solo lo que Vivativo inició.",
    ],
  ];
  const steps = STEPS.map(
    ([title, text]) => `<li><h3>${title}</h3><p>${text}</p></li>`,
  ).join("\n");

  const FAQ = [
    [
      "¿Ya la puedo instalar?",
      "Todavía no está publicada en Visual Studio Marketplace ni en Open VSX. El código es público y está en desarrollo.",
    ],
    [
      "¿Reemplaza a Android Studio, Gradle o Docker?",
      "No. Los coordina desde VS Code. Para Android seguís necesitando el SDK y un JDK, y para contenedores, Docker.",
    ],
    [
      "¿Envía información a algún servidor?",
      "No tiene cuentas ni telemetría. Las conexiones y comandos que ejecuta son los de tu proyecto, después de que los apruebes.",
    ],
    [
      "¿En qué idiomas está?",
      "Español, inglés y portugués de Brasil. Sigue el idioma de VS Code o lo elegís en el panel. Los nombres de la paleta de comandos siguen el idioma de VS Code.",
    ],
    ["¿Cuánto cuesta?", "Es software libre bajo licencia MIT."],
  ];
  const faq = FAQ.map(
    ([question, answer]) =>
      `<details><summary>${question}</summary><p>${answer}</p></details>`,
  ).join("\n");

  // Real captures of the extension; the build copies them from assets/.
  const capture = (file, width, height, alt, eager = false) =>
    `<img src="/assets/img/screens/${file}" width="${width}" height="${height}" alt="${alt}"${eager ? "" : ' loading="lazy"'}>`;
  const preview = `<figure class="preview">
${capture("panel.png", 972, 605, "El panel de control de Vivativo con un proyecto de ejemplo en marcha: dos servicios listos y botones para ver la web, ver los registros y detener.", true)}
<figcaption>Captura real de Vivativo en VS Code con un proyecto de ejemplo.</figcaption>
</figure>`;

  const SCREENS = [
    [
      "ready.png",
      1440,
      798,
      "Siempre sabés qué hacer",
      "El panel muestra en qué etapa estás y recomienda un paso.",
    ],
    [
      "plan.png",
      1440,
      870,
      "Ves todo antes de ejecutar",
      "Cada comando, el orden y cómo se sabe que cada servicio está listo.",
    ],
    [
      "web.png",
      1440,
      870,
      "Tu web al lado del código",
      "La vista web se abre dentro de VS Code o en tu navegador.",
    ],
    [
      "live.png",
      1440,
      870,
      "Tu emulador dentro de VS Code",
      "Pantalla en vivo, experimental, con un emulador de Android.",
    ],
  ];
  const screens = SCREENS.map(
    ([file, width, height, title, text]) =>
      `<li><figure><a href="/assets/img/screens/${file}">${capture(file, width, height, `${title}. ${text}`)}</a><figcaption><strong>${title}</strong> ${text}</figcaption></figure></li>`,
  ).join("\n");

  return {
    file: "index.html",
    html: page({
      file: "index.html",
      title: "Vivativo · Compañero de desarrollo Android para VS Code",
      description:
        "Extensión libre para VS Code que reúne emuladores Android, servicios, bases de datos y recarga automática en un solo panel.",
      body: `<section class="hero">
<div class="wrap hero-grid">
<div>
<p class="pill">En desarrollo · Todavía sin publicar</p>
<h1>Todo tu proyecto Android, <span>en vivo</span> en un solo panel</h1>
<p class="lead">El emulador, el backend, las bases de datos y la recarga, coordinados desde VS Code. Siempre sabés qué está pasando y cuál es el próximo paso.</p>
<p class="actions">
<a class="button" href="#funciones">Ver qué hace</a>
<a class="button button-ghost" href="${SITE.repository}" rel="noopener">Código en GitHub</a>
</p>
<ul class="hero-facts">
<li>Libre, licencia MIT</li>
<li>Sin cuentas ni telemetría</li>
<li>Español, inglés y portugués</li>
</ul>
</div>
${preview}
</div>
</section>

<section id="pantallas" class="section section-soft">
<div class="wrap">
<p class="kicker">Así se ve</p>
<h2>Capturas de la extensión funcionando</h2>
<p class="section-lead">Tomadas en VS Code con un proyecto de ejemplo y un emulador temporal. Tocá una para verla en tamaño completo.</p>
<ul class="screens">
${screens}
</ul>
</div>
</section>

<section id="funciones" class="section">
<div class="wrap">
<p class="kicker">Todo en un lugar</p>
<h2>Lo que antes repartías entre varias ventanas</h2>
<p class="section-lead">El panel se organiza por lo que querés lograr. No reemplaza al SDK de Android, Gradle, ADB, Docker ni a tus bases de datos: los coordina.</p>
<ul class="areas">
${areas}
</ul>
</div>
</section>

<section id="como-funciona" class="section section-ink">
<div class="wrap">
<p class="kicker">Cómo funciona</p>
<h2>Tres etapas, siempre a la vista</h2>
<ol class="steps">
${steps}
</ol>
<div class="two config">
<div>
<h3>Una configuración que podés leer</h3>
<p>Un archivo <code>vivativo.yaml</code> describe cómo arranca tu proyecto. Vivativo escribe el borrador y, si tenés la extensión YAML de Red Hat, el editor lo valida mientras lo completás.</p>
</div>
<pre><code>version: 1
workspace:
  name: mi-app
  defaultProfile: dev
profiles:
  dev:
    services: [api]
services:
  api:
    adapter: command
    exec: { file: node, args: [./server.cjs] }
    health: { type: http, url: "http://127.0.0.1:3000/readyz" }
    watch: { strategy: restart, include: ["server.cjs"] }</code></pre>
</div>
</div>
</section>

<section class="section">
<div class="wrap two">
<div class="panel">
<h2>Vos mandás</h2>
<ul class="checks">
<li>No ejecuta nada en carpetas en las que no confiás.</li>
<li>Pide aprobación antes de ejecutar comandos o modificar un dispositivo.</li>
<li>Nunca detiene programas ajenos, borra emuladores ni elimina volúmenes de datos.</li>
<li>Guarda las credenciales en el almacén seguro de VS Code.</li>
<li>Detener está disponible aunque haya otra acción en curso.</li>
</ul>
<p><a href="/seguridad.html">Cómo cuidamos tu equipo</a></p>
</div>
<div class="panel">
<h2>Requisitos</h2>
<ul class="checks">
<li>VS Code 1.99 o posterior.</li>
<li>Compatible con npm, pnpm y yarn, también en Windows.</li>
<li>Para Android: SDK de Android, un JDK y las herramientas de línea de comandos.</li>
<li>Para la pantalla en vivo: el servidor oficial de scrcpy 5.0.1.</li>
<li>Para servicios en contenedores: Docker local.</li>
<li>Windows x64, Linux o macOS. La verificación está más avanzada en Windows y Linux; macOS todavía no está verificado.</li>
</ul>
</div>
</div>
</section>

<section class="section section-soft">
<div class="wrap faq">
<h2>Preguntas frecuentes</h2>
${faq}
</div>
</section>

<section id="estado" class="section">
<div class="wrap">
<div class="cta">
<h2>Estado del proyecto</h2>
<p>Vivativo es un candidato de desarrollo. <strong>Todavía no está publicado en Visual Studio Marketplace ni en Open VSX</strong> y no tiene una versión estable. Algunas funciones están en validación.</p>
<p class="actions">
<a class="button" href="${SITE.repository}/blob/main/ROADMAP.md" rel="noopener">Ver el avance detallado</a>
<a class="button button-ghost" href="/soporte.html">Contacto y soporte</a>
</p>
</div>
</div>
</section>`,
    }),
  };
}
