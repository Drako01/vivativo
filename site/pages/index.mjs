import { page, SITE } from "../layout.mjs";

const FEATURES = [
  [
    "Un panel para todo",
    "El Panel de Control reúne el workspace, Android, las bases de datos y los diagnósticos en una pestaña central que podés sacar a una ventana propia.",
  ],
  [
    "Orquestación con dependencias",
    "Levanta los servicios en el orden correcto, en paralelo cuando se puede, y espera que cada uno esté realmente listo. Si uno se cae, puede reiniciarlo con reintentos limitados.",
  ],
  [
    "Bases de datos comprobadas",
    "PostgreSQL, MySQL, MariaDB, MongoDB, Redis y Valkey se dan por listas solo cuando una conexión autenticada responde. SQL Server está incluido y pendiente de verificación contra un servidor real.",
  ],
  [
    "Emuladores Android",
    "Revisá las imágenes instaladas, creá emuladores sin sobrescribir los existentes, arrancalos y guardá capturas de pantalla dentro del propio emulador.",
  ],
  [
    "Android en vivo dentro de VS Code",
    "Mirá el emulador en una pestaña del editor, tocá, escribí con tildes y desplazá con la rueda. Función experimental que usa el servidor oficial de scrcpy que vos elegís.",
  ],
  [
    "Recarga inteligente",
    "Reconstruye y reinstala solo cuando cambia lo que corresponde. En servicios Go, si la compilación falla, la versión anterior sigue funcionando.",
  ],
  [
    "Docker Compose con cuidado",
    "Inicia el servicio que declarás y, al detener, frena solo lo que inició. No borra contenedores ni volúmenes.",
  ],
  [
    "Errores que se entienden",
    "Cada fallo explica qué pasó y qué hacer. El informe de diagnóstico oculta contraseñas y claves, y queda sin guardar para que lo revises antes de compartirlo.",
  ],
  [
    "Diagnóstico que ayuda",
    "El Doctor revisa tus herramientas de Android. Si una instalación se rechaza o la app se cierra al abrir, ves el motivo y la traza.",
  ],
  [
    "Datos a la vista",
    "Inspeccioná en solo lectura los nombres de tablas y colecciones, también de archivos SQLite, sin leer ningún registro.",
  ],
  [
    "También en computadoras justas",
    "El panel muestra memoria y CPU, y ofrece un perfil liviano para el emulador y para el video.",
  ],
  [
    "En tu idioma",
    "La interfaz está disponible en español, inglés y portugués de Brasil.",
  ],
];

const STEPS = [
  [
    "Escaneá",
    "Vivativo reconoce tu proyecto sin ejecutar nada y propone un borrador de configuración.",
  ],
  [
    "Revisá y aprobá",
    "Ves cada comando antes de que se ejecute. Si algo relevante cambia, pide aprobación otra vez.",
  ],
  [
    "Trabajá",
    "Los servicios arrancan en orden, el emulador queda a la vista y la recarga actúa sobre lo que cambiaste.",
  ],
];

const cards = FEATURES.map(
  ([title, text]) => `<li class="card"><h3>${title}</h3><p>${text}</p></li>`,
).join("\n");
const steps = STEPS.map(
  ([title, text]) => `<li><h3>${title}</h3><p>${text}</p></li>`,
).join("\n");

export default {
  file: "index.html",
  html: page({
    file: "index.html",
    title: "Vivativo · Compañero de desarrollo Android para VS Code",
    description:
      "Extensión libre para VS Code que orquesta emuladores Android, servicios, bases de datos y recarga inteligente desde un solo workspace.",
    body: `<section class="hero">
<div class="wrap hero-grid">
<div>
<p class="pill">En desarrollo · Todavía sin publicar</p>
<h1>Tu proyecto Android completo, <span>en vivo</span> dentro de VS Code</h1>
<p class="lead">Vivativo coordina el emulador, el backend, las bases de datos y la recarga de tu aplicación desde un solo workspace, con las herramientas que ya usás.</p>
<p class="actions">
<a class="button" href="${SITE.repository}" rel="noopener">Ver el código en GitHub</a>
<a class="button button-ghost" href="#funciones">Conocer las funciones</a>
</p>
</div>
<img class="hero-mark" src="/assets/img/vivativo-mark.svg" alt="" width="320" height="320">
</div>
</section>

<section id="funciones" class="section">
<div class="wrap">
<h2>Qué hace</h2>
<p class="section-lead">No reemplaza al SDK de Android, Gradle, ADB, Docker ni a tus bases de datos: los coordina.</p>
<ul class="cards">
${cards}
</ul>
</div>
</section>

<section id="como-funciona" class="section section-ink">
<div class="wrap">
<h2>Cómo funciona</h2>
<ol class="steps">
${steps}
</ol>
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
</section>

<section class="section">
<div class="wrap two">
<div>
<h2>Vos mandás</h2>
<ul class="checks">
<li>Funciona en tu equipo, sin cuenta ni telemetría.</li>
<li>No ejecuta nada en carpetas en las que no confiás.</li>
<li>Pide aprobación antes de ejecutar comandos o modificar un dispositivo.</li>
<li>Nunca detiene programas ajenos, borra emuladores ni elimina volúmenes de datos.</li>
<li>Guarda las credenciales en el almacén seguro de VS Code.</li>
</ul>
<p><a href="/seguridad.html">Cómo cuidamos tu equipo</a></p>
</div>
<div>
<h2>Requisitos</h2>
<ul class="checks">
<li>VS Code 1.99 o posterior.</li>
<li>Compatible con npm, pnpm y yarn, también en Windows.</li>
<li>Para Android: SDK de Android, un JDK y las herramientas de línea de comandos.</li>
<li>Para la vista en vivo: el servidor oficial de scrcpy 5.0.1.</li>
<li>Para servicios en contenedores: Docker local.</li>
<li>Windows x64, Linux o macOS. La verificación está más avanzada en Windows y Linux; macOS todavía no está verificado.</li>
</ul>
</div>
</div>
</section>

<section id="estado" class="section section-soft">
<div class="wrap">
<h2>Estado del proyecto</h2>
<p class="section-lead">Vivativo es un candidato de desarrollo. <strong>Todavía no está publicado en Visual Studio Marketplace ni en Open VSX</strong> y no tiene una versión estable. Algunas funciones están en validación.</p>
<p class="actions">
<a class="button" href="${SITE.repository}/blob/main/ROADMAP.md" rel="noopener">Ver el avance detallado</a>
<a class="button button-ghost dark" href="/soporte.html">Contacto y soporte</a>
</p>
</div>
</section>`,
  }),
};
