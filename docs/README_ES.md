# Vivativo

![Vivativo](../assets/brand/vivativo-banner.svg)

**One workspace. Every service. Live.**

El compañero de desarrollo Android para VS Code. Vivativo busca coordinar el emulador, Gradle, ADB, backend, frontend, bases de datos y herramientas existentes desde un workspace, con visualización interactiva y actualización selectiva.

**Estado:** candidato interno en desarrollo. El uso manual de Live View, los procesos Windows gestionados, el ciclo de vida completo de bases y los pilotos reales aún no están verificados. No hay publicación estable autorizada.

## Empezar

Requisitos: Node.js 22+, pnpm 10.11.0, VS Code 1.99+ y Android SDK/JDK si se trabaja con dispositivos.

```bash
git clone https://github.com/Drako01/vivativo.git
cd vivativo
pnpm install --frozen-lockfile
pnpm verify:pr
```

Abrir el repositorio en VS Code, ejecutar F5 y abrir un fixture local. Escanear el workspace, generar y revisar el manifiesto, aprobar el plan y ejecutar Start Workspace. Para Android, seleccionar un emulador existente y un APK ya compilado mediante su metadata de Gradle. El inventario de imágenes Android filtra las instalaciones locales por API mínima, ABI y variante Google Play, sin descargar paquetes ni crear AVDs. La instalación no implica que exista streaming interactivo. El framing H.264 de scrcpy 5.0.1 está implementado con pruebas sintéticas; aún no existe transporte ni decodificación real. El comando Gradle permite revisar una tarea assemble y ejecutarla en POSIX; la ejecución en Windows sigue pendiente de validación de ownership. El comando de captura de logs Android permite consultar una instantánea acotada de una aplicación en ejecución.

## Alcance y calidad

El contrato completo está en [ROADMAP](../ROADMAP.md) y [criterios de aceptación](ACCEPTANCE.md). La detección de motores de base de datos y conexión TCP externa no equivale a salud autenticada; consultar [gestión de bases](database-management.md).

Vivativo es local-first: no hay telemetría integrada, no se ejecutan scripts detectados automáticamente ni se eliminan datos persistentes. Se requiere Workspace Trust y aprobación explícita. Consultar [seguridad](../SECURITY.md).

Los [recursos de marca](../assets/brand) y el [manual de identidad](brand/README.md) son editables y versionados. El material visual conceptual no es evidencia de ejecución.

Desarrollado por Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). Licencia actual MIT; publicación pendiente.

## Live View experimental

Seleccionar un emulador y ejecutar Open Experimental Android Live View. Elegir el servidor scrcpy 5.0.1 de la [publicación oficial](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1). Se valida su hash y se solicita autorización para el modo de solo lectura o control táctil interactivo. No hay audio, grabación ni portapapeles. La reproducción y el control se verificaron en Windows con un emulador API 35 sin ventana; falta la prueba de uso manual.

El comando Navegar emulador Android seleccionado permite aprobar y enviar Atrás, Inicio o Aplicaciones recientes mediante ADB. El modo interactivo conecta gestos de un solo puntero al transporte scrcpy; falta verificarlo en un emulador real.

## Panel de control central

Al seleccionar el icono de Vivativo en la Activity Bar se abre una pestaña de panel de control en el área central del editor. La barra lateral funciona como lanzador, no como superficie de trabajo. El panel concentra orquestación, Android, recarga, diagnóstico y estado de servicios. También se puede abrir desde la paleta de comandos.

El botón Abrir ventana flotante utiliza las ventanas auxiliares nativas de VS Code. También se puede arrastrar la pestaña fuera del editor o usar su menú Mover a una nueva ventana. El lanzador vuelve a mostrar el mismo panel. La validación real de desacople y continuidad de estado sigue pendiente.

Live View interactivo incluye Atrás, Inicio, Aplicaciones recientes, Enter y Retroceso. Con el Canvas enfocado se pueden usar Escape, Enter y Retroceso. No se transmite texto arbitrario ni portapapeles; falta probar los botones a mano.

Live View muestra la tasa local de renderizado y registra métricas agregadas de paquetes y confirmaciones en el canal de salida Vivativo. Los cierres de transporte conocidos permiten reintentar con nueva autorización; no se reintenta ante limpieza incierta o fallos de integridad. No son mediciones de latencia extremo a extremo.

## Recarga inteligente

La recarga del workspace serializa reinicios de servicios administrados y delega HMR nativo. Los cambios de configuración pausan la ejecución. Android Smart Reload revisa una tarea assemble debug y metadata de APK existente del módulo seleccionado. En POSIX observa código fuente, compila y recién después reinstala con install -r, verificando el plan y el emulador. Ante fallos pausa; Windows sigue en modo revisión por ownership pendiente. No es hot-swap de Android.

Se incorpora un supervisor nativo Windows basado en Job Objects y una prueba de integración aislada. Todavía no está conectado a Gradle ni al runtime de producción; la ejecución administrada en Windows continúa restringida hasta validar y empaquetar el helper.

La compilación de desarrollo Windows x64 ahora genera y verifica el supervisor nativo antes de ejecutar Gradle o Android Smart Reload. Si falta el binario o su hash no coincide, se rechaza la ejecución. El runtime general de servicios y la validación física siguen pendientes.

Los servicios y jobs administrados en Windows x64 utilizan ahora el supervisor nativo verificado. Se revisa la identidad del EXE y se conserva el ciclo de inicio, reinicio y detención. Los launchers batch y la aceptación física siguen pendientes.

El inicio de AVD permite elegir gestión administrada o externa. La instancia administrada utiliza el supervisor Windows x64 o el grupo de procesos POSIX y se detiene con el workspace sin solicitar borrado de datos. El modo externo conserva su ciclo independiente. La validación física está pendiente.

Live View ofrece sesiones autorizadas de 2, 10 o 30 minutos. Las pruebas físicas y el fallback interactivo externo siguen pendientes.

El panel permite capturar una imagen Android de solo lectura mediante ADB, también como recuperación ante determinados fallos de Live View. No es streaming interactivo. La prueba de uso manual sigue pendiente.

Live View interactivo acepta caracteres ASCII escritos con foco, flechas y borrado hacia adelante. Sin portapapeles, pegado ni IME. La escritura se verificó en un emulador sin ventana; falta la prueba manual.

Android Smart Reload permite indicar módulos adicionales de Gradle separados por comas, por ejemplo `core/ui,feature/login`. Se revisan las rutas y los archivos de compilación antes de actualizar el APK debug. No implica detección automática de dependencias ni Compose Hot Reload.

Los servicios de **Docker Compose** declarados se inician con `up --wait`; al detener el workspace solo se paran los que inició Vivativo y se conservan contenedores y volúmenes.

**Gestionar credenciales de bases de datos** guarda las credenciales de cada workspace en Secret Storage de VS Code, atadas al endpoint local declarado. PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey y SQL Server ya las usan para verificar la disponibilidad de forma autenticada (SQL Server todavía no se probó contra un servidor real).

**Exportar diagnóstico** abre, sin guardarlo, un informe redactado con estados y registros recientes para que lo revises antes de compartirlo.

Un servicio administrado puede declarar `restart: { maxRetries: 3, backoffMs: 1000 }` para reiniciarse tras una caída, con espera exponencial y límite de intentos. Está desactivado por defecto.

Los servicios administrados pueden comprobar su disponibilidad con `health: { type: command, ... }`. Solo se usa el código de salida y el comando forma parte del plan aprobado.

Los servicios Go pueden declarar `go: { package: ./cmd/server }`: se compila un binario nuevo y solo reemplaza al anterior si la compilación funciona. `timeoutMs` también limita cada compilación.

Marcá los jobs que modifican datos con `kind: job` y `migration: true`. Vivativo pide una confirmación aparte antes de cada ejecución y bloquea a los dependientes si no se aprueba o falla.

Cada ejecución de un pull request adjunta el artefacto **vivativo-vsix** en el job de integración de Windows. Descargalo, descomprimilo e instalalo con `code --install-extension vivativo-<version>.vsix`. Para compilarlo en Windows x64: `pnpm package:vsix`. Son versiones de desarrollo sin publicar.

Smart Reload propone los módulos dependientes que encuentra en los scripts de Gradle. No detecta los accesores `projects.*` ni las dependencias agregadas por plugins de convención; agregalos a mano.

**Crear AVD** arma un emulador con una imagen de sistema que ya tengas instalada. Necesita las herramientas de línea de comandos de Android y un JDK, nunca sobrescribe un AVD existente ni descarga nada.

**Guardar captura en el emulador** deja un PNG en la carpeta `Pictures/Vivativo` del emulador, para abrirlo desde la galería. Nunca reemplaza un archivo existente.

La vista en vivo interactiva desplaza con la rueda del mouse y escribe letras con tilde y la `ñ`. No puede escribir `ç`, `¿`, `¡` ni emojis.

Si Android rechaza una instalación o la aplicación se cierra al abrir, Vivativo explica el motivo y muestra la traza con los secretos ocultos. Nunca desinstala ni instala una versión anterior para esquivar un rechazo.

**Ejecutar Doctor** revisa las herramientas de Android y explica cada problema. **Iniciar o detener el registro en vivo** muestra el registro de una aplicación en ejecución en un canal propio.

En Windows funcionan `npm`, `pnpm`, `yarn` y los demás lanzadores generados por npm: Vivativo ejecuta `node.exe` con el script al que apuntan, sin usar la consola. Otros archivos `.cmd` o `.bat` no se ejecutan, por seguridad.

Los registros muestran hora, orden, servicio e intento. **Abrir registros de servicios** muestra uno o todos. Con la opción `vivativo.logs.writeToFile` se guardan hasta cinco archivos de 1 MB.

La recarga se puede pausar por servicio y muestra sus tiempos. Si falla una compilación de Android, el emulador conserva la versión anterior y se sigue observando.

**Abrir vista web** muestra tu aplicación local dentro de VS Code y ofrece el navegador si la página no permite incrustarse.

Si la vista integrada no te funciona, **Abrir o cerrar el visor externo scrcpy** ejecuta el cliente scrcpy que tengas instalado.

VS Code valida `vivativo.json` con el esquema incluido. Para `vivativo.yaml` hace falta una extensión de YAML, como la de Red Hat.

Al compilar o activar la recarga de Android se ofrecen las tareas encontradas en tus módulos de Gradle. Con varias carpetas abiertas, cada una se analiza por separado; se ejecuta una sesión a la vez.

Si falta una imagen de Compose, **Descargar imagen de Compose** muestra su nombre y la descarga solo cuando la aprobás.

El panel muestra los servicios con sus dependencias y fallos, los emuladores, las vistas activas y la memoria y CPU de la computadora. Con la PC cargada se sugiere primero el perfil liviano del emulador y del video.

**Inspeccionar la estructura de una base** lista nombres de tablas o colecciones, también de archivos SQLite, sin leer ningún registro.
