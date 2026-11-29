import { document, SITE } from "../layout.mjs";

const contact = `<a href="${SITE.companyUrl}" rel="noopener">${SITE.companyUrl.replace("https://", "")}</a>`;

const privacy = {
  file: "privacidad.html",
  title: "Política de privacidad",
  description:
    "Qué datos trata la extensión Vivativo y este sitio: sin cuentas, sin telemetría y sin cookies propias.",
  content: `<p>Esta política cubre dos cosas distintas: la extensión Vivativo para VS Code y este sitio web. El responsable es ${SITE.author} (${SITE.company}), de Argentina, contactable a través de ${contact}.</p>

<h2>La extensión</h2>
<p>Vivativo funciona en tu equipo. <strong>No tiene cuentas de usuario, telemetría, analíticas ni publicidad, y no envía tu código, tus datos ni tus registros a servidores nuestros.</strong> No operamos ningún servidor para la extensión.</p>
<h3>Datos que se tratan en tu equipo</h3>
<ul>
<li><strong>Archivos del proyecto:</strong> lee los necesarios para detectar la configuración y comprobar que el plan aprobado no cambió.</li>
<li><strong>Credenciales de bases de datos:</strong> las que decidas guardar quedan en el almacén seguro de VS Code, asociadas al workspace y al destino local aprobado. Se usan para comprobar que la base está lista. Podés reemplazarlas o borrarlas cuando quieras.</li>
<li><strong>Registros:</strong> los de tus servicios y, si lo pedís, los de tu aplicación Android se muestran en VS Code. Pueden contener datos personales de tu proyecto; la ocultación de secretos es de mejor esfuerzo.</li>
<li><strong>Capturas y video del emulador:</strong> la vista en vivo no graba. Las capturas se muestran en VS Code o, si usás la función correspondiente, se guardan dentro del emulador.</li>
<li><strong>Informe de diagnóstico:</strong> se genera como documento sin guardar. Nada se envía: vos decidís si lo compartís.</li>
</ul>
<h3>Conexiones de red</h3>
<p>La extensión se conecta a direcciones locales de tu equipo para comprobar tus servicios y bases de datos, y usa las herramientas que ya tenés instaladas. Cuando aprobás la ejecución de tu proyecto, <strong>el propio proyecto o herramientas como Gradle, Docker o Go pueden conectarse a Internet</strong>, por ejemplo para descargar dependencias. Si abrís la vista web, se usa tu navegador. VS Code, el Marketplace, GitHub y las demás herramientas tienen sus propias políticas.</p>

<h2>Este sitio</h2>
<p>El sitio es estático. No tiene formularios, cuentas, analíticas ni publicidad, no instala cookies propias, no usa almacenamiento del navegador y no carga recursos de terceros.</p>
<p>Como cualquier servidor web, el proveedor de alojamiento puede registrar datos técnicos de cada visita, como la dirección IP, el navegador, la página pedida y la fecha. Se usan para operar y proteger el servicio, y se conservan según los plazos del proveedor. Los enlaces a sitios externos, como GitHub, se rigen por sus propias políticas.</p>

<h2>Tus derechos (Ley 25.326)</h2>
<p>Podés pedir el acceso, la rectificación, la actualización o la supresión de tus datos personales escribiendo a través de ${contact}.</p>
<p>El titular de los datos personales tiene la facultad de ejercer el derecho de acceso a los mismos en forma gratuita a intervalos no inferiores a seis meses, salvo que se acredite un interés legítimo al efecto conforme lo establecido en el artículo 14, inciso 3 de la Ley N.º 25.326.</p>
<p>La Agencia de Acceso a la Información Pública, en su carácter de Órgano de Control de la Ley N.º 25.326, tiene la atribución de atender las denuncias y reclamos que interpongan quienes resulten afectados en sus derechos por incumplimiento de las normas vigentes en materia de protección de datos personales.</p>
<p>Si visitás desde otro país, también podés tener derechos previstos por tu legislación, como el Reglamento General de Protección de Datos de la Unión Europea. Podés ejercerlos por la misma vía.</p>

<h2>Menores</h2>
<p>Vivativo es una herramienta para desarrolladores y no está dirigida a niñas ni niños. No recopilamos datos de menores a sabiendas.</p>

<h2>Cambios</h2>
<p>Si esta política cambia, publicaremos la nueva versión en esta página con su fecha. Si la extensión llegara a incorporar telemetría o servicios en línea, se informará antes y se actualizará este texto.</p>`,
};

const terms = {
  file: "terminos.html",
  title: "Términos de uso",
  description: "Condiciones de uso de este sitio y de la extensión Vivativo.",
  content: `<h2>Alcance</h2>
<p>Estos términos se aplican al uso de este sitio. El uso, la copia, la modificación y la distribución del software se rigen por la <a href="/licencia.html">licencia MIT</a>. Si algo de esta página contradice la licencia respecto del software, prevalece la licencia.</p>

<h2>Estado del software</h2>
<p>Vivativo está en desarrollo y puede tener errores o cambiar sin aviso. La descripción de funciones refleja el proyecto al momento de la última actualización y no es una promesa de disponibilidad.</p>

<h2>Tu responsabilidad</h2>
<ul>
<li>Usá Vivativo solo con proyectos, equipos, dispositivos y bases de datos sobre los que tengas autorización.</li>
<li>Aprobar un plan significa autorizar la ejecución de código de ese proyecto en tu equipo. Revisalo antes, en especial si no es tuyo. Un archivo de Docker Compose puede acceder a carpetas de tu equipo.</li>
<li>Hacé copias de seguridad de tus datos. No uses Vivativo contra entornos de producción.</li>
<li>Cumplí las licencias y condiciones de las herramientas de terceros que instales, como el SDK de Android, las imágenes del emulador, Docker o los motores de bases de datos.</li>
<li>Revisá cualquier registro o informe antes de compartirlo.</li>
</ul>

<h2>Sin garantía y límite de responsabilidad</h2>
<p>El software y el sitio se ofrecen «tal cual», sin garantías expresas ni implícitas. En la máxima medida permitida por la ley, el autor no responde por daños, pérdidas de datos, interrupciones u otros perjuicios derivados de su uso. Nada de esto limita los derechos que la ley no permite excluir, incluidos los de las personas consumidoras.</p>

<h2>Marca y contenidos</h2>
<p>La licencia MIT cubre el código del proyecto. No concede permiso para presentar productos propios como si fueran Vivativo o como respaldados por el autor. Las marcas de terceros pertenecen a sus titulares.</p>

<h2>Ley aplicable</h2>
<p>Estos términos se rigen por las leyes de la República Argentina. Las controversias se someten a los tribunales competentes de Argentina, sin perjuicio de la jurisdicción que la ley asigne de forma obligatoria a las personas consumidoras.</p>

<h2>Contacto</h2>
<p>Consultas a través de ${contact}.</p>`,
};

const cookies = {
  file: "cookies.html",
  title: "Política de cookies",
  description: "Este sitio no usa cookies propias ni de seguimiento.",
  content: `<p><strong>Este sitio no instala cookies propias, no usa cookies de seguimiento ni de publicidad y no guarda información en el almacenamiento de tu navegador.</strong> Por eso no mostramos un aviso para aceptarlas.</p>
<p>El sitio no incluye analíticas, redes sociales incrustadas, tipografías externas ni otros recursos de terceros que puedan instalar cookies.</p>
<p>Si un proveedor de alojamiento o de protección del sitio necesitara una cookie estrictamente técnica, o si en el futuro agregamos alguna función que use cookies, actualizaremos esta página y, cuando corresponda, pediremos tu consentimiento antes.</p>
<p>Al seguir un enlace externo, como GitHub, se aplican las cookies y políticas de ese sitio. Más información en la <a href="/privacidad.html">política de privacidad</a>.</p>`,
};

const notice = {
  file: "aviso-legal.html",
  title: "Aviso legal",
  description: "Titularidad del sitio y avisos sobre marcas de terceros.",
  content: `<h2>Titular</h2>
<p>Sitio: <a href="/">${SITE.url.replace("https://", "")}</a><br>
Titular: ${SITE.author}, bajo el nombre comercial ${SITE.company}.<br>
País: Argentina.<br>
Contacto: ${contact}.</p>

<h2>Propiedad intelectual</h2>
<p>Los textos, el logotipo y el diseño de Vivativo pertenecen a su autor. El código fuente de la extensión y de este sitio se publica bajo <a href="/licencia.html">licencia MIT</a>. No se afirma el registro de ninguna marca.</p>

<h2>Marcas de terceros</h2>
<p>Android es una marca de Google LLC. Visual Studio Code, Windows y SQL Server son marcas de Microsoft Corporation. Docker es una marca de Docker, Inc. PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey, Go, Node.js, Gradle y scrcpy son nombres o marcas de sus respectivos titulares. Se mencionan solo para describir compatibilidad. Vivativo no está afiliado, patrocinado ni respaldado por ellos.</p>

<h2>Enlaces externos</h2>
<p>No controlamos el contenido ni las políticas de los sitios externos enlazados.</p>`,
};

export function licensePage(license) {
  const escaped = license
    .trim()
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  return {
    file: "licencia.html",
    title: "Licencia MIT",
    description: "Vivativo es software libre bajo licencia MIT.",
    content: `<p>Vivativo es software libre y se distribuye bajo la licencia MIT. En resumen: podés usarlo, copiarlo, modificarlo y distribuirlo, también con fines comerciales, siempre que conserves el aviso de derechos de autor y el texto de la licencia. Se entrega sin garantía.</p>
<p>El resumen es orientativo. El texto que vale es el original en inglés:</p>
<pre class="license" lang="en"><code>${escaped}</code></pre>

<h2>Componentes de terceros</h2>
<p>La extensión incluye bibliotecas de código abierto, entre ellas los controladores <code>pg</code>, <code>mysql2</code>, <code>mongodb</code> y <code>tedious</code>, junto con sus dependencias, bajo licencias como MIT, ISC, BSD y Apache-2.0. El paquete instalable incluye el archivo <code>THIRD_PARTY_LICENSES.txt</code> con sus textos. El detalle está en los <a href="${SITE.repository}/blob/main/THIRD_PARTY_NOTICES.md" rel="noopener">avisos de terceros</a>.</p>
<p>Vivativo no incluye ni redistribuye el SDK de Android, imágenes de emulador ni el servidor de scrcpy. Esos componentes los instalás vos y se rigen por sus propias licencias.</p>`,
  };
}

const security = {
  file: "seguridad.html",
  title: "Seguridad",
  description:
    "Cómo Vivativo protege tu equipo y cómo reportar una vulnerabilidad.",
  content: `<h2>Principios</h2>
<ul>
<li><strong>Confianza explícita:</strong> en carpetas no confiables no se ejecuta nada.</li>
<li><strong>Aprobación atada al contenido:</strong> si cambian los comandos o archivos revisados, hay que aprobar de nuevo.</li>
<li><strong>Solo lo propio:</strong> Vivativo detiene únicamente los procesos y servicios que inició.</li>
<li><strong>Sin destrucción de datos:</strong> no borra emuladores ni volúmenes, y no acepta licencias ni descarga imágenes sin que lo sepas.</li>
<li><strong>Secretos protegidos:</strong> las credenciales van al almacén seguro de VS Code y se ocultan en los informes.</li>
</ul>

<h2>Límites que conviene conocer</h2>
<ul>
<li>Vivativo no es un entorno aislado: el código que aprobás se ejecuta con tus permisos.</li>
<li>Las comprobaciones locales de bases de datos no autentican al servidor. Verificá qué programa usa cada puerto y usá usuarios de desarrollo con permisos mínimos.</li>
<li>La vista en vivo no abre puertos nuevos, pero cualquier programa de tu equipo con acceso a ADB puede controlar el emulador.</li>
<li>La ocultación de secretos es de mejor esfuerzo: revisá antes de compartir.</li>
</ul>
<p>El detalle técnico, en inglés, está en la <a href="${SITE.repository}/blob/main/SECURITY.md" rel="noopener">política de seguridad del repositorio</a>.</p>

<h2>Reportar una vulnerabilidad</h2>
<p><strong>No publiques vulnerabilidades en un reporte público.</strong> Escribinos en privado a través de ${contact}, indicando la versión, el sistema operativo y los pasos para reproducirla. No envíes contraseñas, claves, capturas con datos personales ni registros sin revisar. Confirmaremos la recepción y coordinaremos la publicación una vez corregida.</p>`,
};

const support = {
  file: "soporte.html",
  title: "Soporte",
  description: "Cómo pedir ayuda, reportar errores y contactar a Vivativo.",
  content: `<h2>Reportar un error o proponer una mejora</h2>
<p>Usá las <a href="${SITE.repository}/issues" rel="noopener">incidencias en GitHub</a>. Son públicas: no incluyas contraseñas, claves ni datos personales.</p>
<p>Para que podamos reproducirlo, contá:</p>
<ol>
<li>Qué esperabas y qué pasó, con el código de error que muestra Vivativo.</li>
<li>Sistema operativo y versiones de VS Code y de la extensión.</li>
<li>Los pasos para repetirlo.</li>
<li>Si querés, el informe de <strong>Exportar diagnóstico</strong>, después de revisarlo.</li>
</ol>

<h2>Preguntas frecuentes</h2>
<h3>¿Ya puedo instalarla desde el Marketplace?</h3>
<p>Sí. Está en <a href="${SITE.marketplace}" rel="noopener">Visual Studio Marketplace</a> y en <a href="${SITE.openVsx}" rel="noopener">Open VSX</a>, publicada por <strong>armotusitio</strong>.</p>
<h3>¿Tiene costo?</h3>
<p>El código es libre bajo <a href="/licencia.html">licencia MIT</a> y no requiere cuenta.</p>
<h3>¿Descarga componentes de Android?</h3>
<p>No. Usa el SDK, las imágenes y las herramientas que ya tenés instaladas.</p>

<h2>Contacto</h2>
<p>Para consultas privadas, usá los medios publicados en ${contact}. Para vulnerabilidades, seguí las indicaciones de <a href="/seguridad.html">Seguridad</a>.</p>
<p>El soporte es de mejor esfuerzo, sin plazos de respuesta garantizados.</p>`,
};

export function textPages(license) {
  return [
    privacy,
    terms,
    cookies,
    notice,
    licensePage(license),
    security,
    support,
  ].map((entry) => ({ file: entry.file, html: document(entry) }));
}
