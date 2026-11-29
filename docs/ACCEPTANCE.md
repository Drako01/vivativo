# Criterios de aceptación del plan maestro

Estos son los 80 entregables del plan maestro de Vivativo. Consultar `ROADMAP.md` para el estado actual. Los paquetes A–I son P0; J es expansión posterior. Un entregable solo se declara verificado con evidencia de su aceptación. No publicar sin los gates de release ni sustituir pruebas reales por mocks.

## A — Fundación y contratos

- **A01 — Bootstrap pnpm/TS/esbuild:** Checkout limpio instala con lockfile y compila.
- **A02 — Manifest de extensión:** F5 activa comandos y vista sin errores.
- **A03 — Contratos de servicio y adaptador:** Interfaces strict y pruebas de tipos.
- **A04 — Schema `vivativo.yaml`:** Valida fixture válido y rechaza inválidos.
- **A05 — Error taxonomy:** Errores tipados, sin secretos en serialization.
- **A06 — ADRs iniciales:** Host, bridge, security y scope registrados.
- **A07 — Setup de lint/format/test:** Scripts rápidos reproducibles.
- **A08 — Documentación inicial:** README, ROADMAP, AGENTS, SECURITY y licencia MIT (confirmada por el titular).

## B — Scanner y perfiles

- **B01 — Workspace scanner acotado:** Ignora caches y no ejecuta código.
- **B02 — Detección Node/Next/React:** Reconoce scripts y gestor correcto.
- **B03 — Detección Go/JVM/Python/PHP:** Identifica manifest sin falsos comandos automáticos.
- **B04 — Detección Android/Gradle:** Identifica módulo, wrapper y variantes candidatas.
- **B05 — Detección Compose/tasks/launchers:** Muestra evidencia de cada fuente.
- **B06 — Resolver multi-root:** Identidades distintas para servicios homónimos.
- **B07 — Generación de manifiesto:** Preview y confirmación; sin sobreescribir.
- **B08 — Perfiles y revisión de plan:** Cambios de plan invalidan aprobación.

## C — Runtime y ciclo de vida

- **C01 — DAG topológico:** Ciclos y referencias inválidas rechazados.
- **C02 — Scheduler de dependencias:** Espera readiness/completed y paralelismo limitado.
- **C03 — Process runner POSIX:** stdout/stderr, cancel y árbol propio comprobados.
- **C04 — Process runner Windows:** Rutas con espacios, .cmd y stop seguro comprobados.
- **C05 — Health probes:** HTTP, TCP y comando con timeout/retry.
- **C06 — Ownership registry:** Recursos ajenos no se detienen.
- **C07 — Port conflict detection:** Diagnóstico sin matar ocupante.
- **C08 — Restart/recovery policy:** Backoff, límite de reintentos y stop inverso.

## D — Infraestructura y full stack

- **D01 — Command adapter:** Ejecuta launcher existente una sola vez.
- **D02 — Docker Compose adapter:** Respeta proyecto, servicio, health y volúmenes.
- **D03 — PostgreSQL readiness:** DB healthy antes de API; datos preservados.
- **D04 — MySQL/MariaDB readiness:** Fixture con persistencia y auth redactada.
- **D05 — Node/Next adapter:** Dev script/HMR nativo, sin watcher redundante.
- **D06 — Go adapter:** Build correcto y restart selectivo.
- **D07 — Migration jobs:** Acción explícita, éxito/fallo y dependientes bloqueados.
- **D08 — Logs unificados:** Rotación y correlation por servicio.

## E — Android lifecycle

- **E01 — SDK/JDK discovery:** Windows y POSIX; local.properties y rutas con espacios.
- **E02 — ADB inventory:** Serial, AVD, estado; físico nunca implícito.
- **E03 — System image selection:** AOSP/Google APIs/Play; excluye perfiles no compatibles.
- **E04 — AVD create/boot:** Serial ausente, error temprano, sin borrar datos.
- **E05 — Build variant resolver:** APK debug correcto sin hardcode de package.
- **E06 — Gradle build runner:** Salida en vivo, incremental y cancelación.
- **E07 — APK install/launch:** install -r, actividad y foreground verificados.
- **E08 — Android Doctor y Logcat:** Clasifica fallo de SDK, boot, build, install y crash.

## F — Android Live View

- **F01 — Spike de decoder/bridge:** Video real en VS Code mínimo soportado o ADR de alternativa.
- **F02 — Versión fijada de scrcpy:** Hash/licencia/compatibilidad verificados.
- **F03 — Sesión de transporte:** Autenticación, framing, backpressure y cleanup.
- **F04 — Canvas/video renderer:** Escala, orientación, resize y error visible.
- **F05 — Control touch y drag:** Coordenadas correctas con letterbox/rotación.
- **F06 — Teclado y navegación:** Back/Home y entrada autorizada; sin clipboard implícito.
- **F07 — Reconnect y fallback externo:** Desconexión no rompe el Extension Host.
- **F08 — Métricas de streaming:** FPS/latencia/consumo medidos con fixture real.

## G — Smart Reload y vista web

- **G01 — Watcher por servicio:** Includes/excludes, sin loops por archivos generados.
- **G02 — Debounce y coalescing:** Una operación por ráfaga; cambios nuevos quedan pendientes.
- **G03 — Impact classifier:** Cambios UI no reinician DB ni Android ajeno.
- **G04 — Reload strategies:** Native HMR, restart, redeploy y manual review explícitos.
- **G05 — Android incremental redeploy:** Guarda cambios, actualiza app y conserva datos.
- **G06 — Fallback de build fallido:** UI stale y último estado funcional cuando posible.
- **G07 — Web Preview:** Respeta CSP y ofrece fallback navegador.
- **G08 — Reload metrics y pause:** Control por servicio y tiempos medidos.

## H — UX, seguridad y diagnósticos

- **H01 — Dashboard servicios y dependencias:** Estado detallado y accesible.
- **H02 — Device manager UI:** Selección clara, sin confundir dispositivo/ventana/stream.
- **H03 — Status bar y command palette:** Start/Stop/Restart/Doctor y navegación teclado.
- **H04 — Workspace Trust y plan approvals:** Ninguna ejecución en Restricted Mode.
- **H05 — SecretStorage y redacción:** Tests de secretos en logs/export/diagnóstico.
- **H06 — CSP y message validation:** Rechazo de mensajes malformados y privilegios excesivos.
- **H07 — Resource monitor y perfiles livianos:** Presión RAM/CPU visible y controles no intrusivos.
- **H08 — i18n y accesibilidad:** Español/inglés; pt-BR según decisión, tests de foco y contraste.

## I — Pilotos, QA y publicación

- **I01 — Fixtures unit/integration:** CI reproducible sin recursos externos reales.
- **I02 — VS Code extension host tests:** Activación, Webviews y Workspace Trust comprobados.
- **I03 — Rumbelia end-to-end Windows:** Todos los escenarios obligatorios de sección 17.
- **I04 — RedEvent y ArmoTuSitio:** Go/Next/Postgres y PHP/MySQL validados en sus perfiles.
- **I05 — Virelua y dispositivo separado:** No interferir con AVD/servicios de Rumbelia; Capacitor según scope.
- **I06 — Benchmark y auditoría:** Presupuestos medidos, amenazas y licencias revisadas.
- **I07 — VSIX limpio y smoke install:** Instala/desinstala en VS Code limpio, sin secretos.
- **I08 — Release Marketplace/Open VSX:** Nombre validado, publicación autorizada y documentación de soporte.

## J — Expansión de plataforma

- **J01 — Linux/macOS E2E:** Matriz real; plataforma anunciada solo tras aprobación.
- **J02 — Remote SSH/WSL/Dev Containers:** Host local/remoto separado, pairing seguro.
- **J03 — Flutter y React Native/Expo:** Hot reload/refresh efectivo en fixtures reales.
- **J04 — Java Spring/Python/.NET/Rust:** Adaptadores con health y reload específicos.
- **J05 — MongoDB/Redis y DB inspector read-only:** No exponer datos ni credenciales.
- **J06 — API Inspector/OpenAPI:** Requests aprobadas y respuestas limitadas.
- **J07 — iOS/macOS simulator:** Investigación y soporte solo tras comprobar requisitos/licencias.
- **J08 — Kubernetes/Tilt y SDK de adaptadores:** Contexto local explícito, contratos y permisos revisados.

## Reglas de continuidad

- Mantener PRs pequeños y coherentes, uno activo a la vez, sobre `main` verificado.
- Actualizar `ROADMAP.md` con cada entrega; diferenciar código, evidencia y validación física pendiente.
- Mantener checks obligatorios, lockfile congelado y protecciones de rama. No publicar ni cambiar licencia sin autorización específica.
- Las pruebas físicas de Windows, Android y los pilotos deben registrarse como pendientes de validación del titular cuando corresponda. Continuar trabajo independiente sin falsear resultados.

## Database scope extension

- **DB01:** Detect supported engine evidence without accessing records or credentials.
- **DB02:** Explicit external attachment cannot terminate or modify the instance.
- **DB03:** Authenticated readiness per engine with real disposable fixtures.
- **DB04:** Managed isolated lifecycle with persistent data across restart and stop.
- **DB05:** Migration jobs and read-only inspection with SecretStorage and redaction.
- **DB06:** Multiple databases per Android workspace, non-default ports and no cross-workspace interference.

DB01–DB02 are being implemented; DB03 has an initial PostgreSQL implementation and DB05 an initial SecretStorage lifecycle; the rest remains pending. D03/D04 and J05 remain the original roadmap traceability IDs.
