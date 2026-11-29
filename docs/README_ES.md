# Vivativo

**One workspace. Every service. Live.**

El compañero de desarrollo Android para VS Code. Arrancá tu backend, tu web, tus contenedores y tus bases de datos en el orden correcto, trabajá con el emulador de Android y mirá lo que está pasando, todo desde un panel que te dice cuál es el próximo paso. Nada se ejecuta hasta que lo veas y lo apruebes.

[English](../README.md) · [Sitio web](https://vivativo.armotusitio.com.ar) · [Reportar un problema](https://github.com/Drako01/vivativo/issues)

> **Versión preliminar.** Vivativo es un proyecto nuevo. La pantalla en vivo es experimental y todavía hay entornos sin verificar: ver [Limitaciones conocidas](#limitaciones-conocidas).

![El panel de control de Vivativo con un proyecto de ejemplo en marcha](../assets/screenshots/es/running.png)

## Siempre sabés qué hacer

El panel muestra en qué etapa está tu proyecto — configurar, iniciar, en marcha — y recomienda un paso. Las acciones se agrupan por lo que querés lograr, cada una explica qué hace y, si todavía no la podés usar, te dice por qué. **Detener** sigue disponible mientras otra acción está en curso.

![El panel recomienda iniciar el proyecto](../assets/screenshots/es/ready.png)

## Ves todo antes de que se ejecute

Revisás cada comando con sus argumentos, el orden, cómo se sabe que cada servicio está listo y las tareas que modifican datos. Vos aprobás, y Vivativo vuelve a preguntar si cambia algo relevante.

![El plan de ejecución de un proyecto de ejemplo](../assets/screenshots/es/plan.png)

## Tu web al lado del código

![La vista web junto al panel de control](../assets/screenshots/es/web.png)

## Tu emulador dentro de VS Code (experimental)

Mirá y tocá el emulador de Android en una pestaña del editor, con Atrás, Inicio y Recientes, desplazamiento y escritura. Usa el archivo del servidor oficial de [scrcpy 5.0.1](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1), que descargás y elegís vos.

![La pantalla en vivo con los ajustes de un emulador de Android](../assets/screenshots/es/live.png)

## Funciones

### Proyecto

- Analiza tu proyecto sin ejecutar nada: Node.js, Next.js, React, módulos de apps Android, bases de Docker Compose y archivos SQLite.
- Prepara un borrador de `vivativo.yaml` para que lo revises, arranca los servicios según sus dependencias y espera que cada uno esté realmente listo.
- Al guardar reinicia lo que cambió, reintenta con un límite los servicios que se caen y detiene solo lo que inició.
- En Windows funcionan `npm`, `pnpm` y `yarn` sin usar la consola.
- Registros por servicio y un informe de diagnóstico con los secretos ocultos.

### Android

- Revisa tu computadora y explica cómo resolver cada problema.
- Crea y enciende emuladores sin sobrescribir los que ya tenés.
- Compila con Gradle, instala y abre tu app, y te dice el motivo si Android rechaza la instalación o la app se cierra al abrir.
- Mensajes de la app, en vivo o recientes, y capturas en VS Code o en la galería del emulador.
- Actualización automática opcional: al guardar, vuelve a compilar e instalar la app de depuración.

### Bases de datos

- Comprobación autenticada de PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey y SQL Server.
- Vista de la estructura en solo lectura, también de SQLite. No lee ningún registro.
- Las contraseñas se guardan en el almacén seguro de VS Code.
- Servicios de Docker Compose; las imágenes se descargan solo si lo aprobás.

La interfaz está en **español, inglés y portugués de Brasil**: sigue el idioma de VS Code o lo elegís en el panel (`vivativo.language`). Los nombres de la paleta de comandos siguen el idioma de VS Code.

## Primeros pasos

1. Instalá **Vivativo** (editor `armotusitio`) desde la vista de extensiones.
2. Abrí la carpeta de tu proyecto y hacé clic en el ícono de Vivativo en la barra de actividades.
3. **Crear configuración**: revisá el borrador, agregá las comprobaciones y guardalo como `vivativo.yaml`.
4. **Iniciar proyecto**: leé lo que se va a ejecutar y aprobalo.
5. **Detener** cierra solo lo que inició Vivativo.

Un perfil debe incluir todos los servicios que ejecuta, también aquellos de los que otros dependen. Hay ejemplos de configuración en el [README en inglés](../README.md#configuration) y en la [guía de bases de datos](database-management.md).

## Requisitos

VS Code de escritorio 1.99 o posterior con una carpeta local, en Windows x64, Linux o macOS. Para Android: SDK, un JDK y las herramientas de línea de comandos. Para la pantalla en vivo: el archivo del servidor scrcpy 5.0.1. Para contenedores: Docker local. Vivativo coordina estas herramientas; no las reemplaza ni las instala.

## Privacidad y seguridad

Funciona en tu equipo, sin cuentas ni telemetría. Para ejecutar algo necesita Confianza del Workspace y tu aprobación. No detiene programas ajenos, no borra emuladores ni volúmenes, no desinstala aplicaciones, no acepta licencias ni descarga componentes de Android o scrcpy. El código que aprobás se ejecuta con tus permisos y ocultar secretos en los registros no es infalible. Consultá la [política de seguridad](../SECURITY.md).

## Limitaciones conocidas

- La pantalla en vivo es experimental.
- Sin verificar: SQL Server contra un servidor real, un cliente scrcpy externo real, la compilación de proyectos Gradle grandes, macOS, los temas de alto contraste y los lectores de pantalla.
- No admite ventanas remotas (SSH, WSL, Dev Containers).

Las capturas muestran Vivativo 0.1.0 en VS Code con un proyecto de ejemplo y un emulador temporal.

Desarrollado por Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). Licencia [MIT](../LICENSE).
