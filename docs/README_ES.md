# Vivativo

![Vivativo](../assets/brand/vivativo-banner.svg)

**One workspace. Every service. Live.**

El compañero de desarrollo Android para VS Code. Vivativo convierte tu workspace en un entorno de desarrollo en marcha: coordina el SDK de Android, ADB, Gradle, Docker y tus bases de datos, sin reemplazarlos, y no ejecuta nada que no hayas revisado.

> **Sin publicar.** No hay versión estable. Las funciones existen y están probadas como indica la sección Estado del [README en inglés](../README.md#status); faltan los pilotos y la autorización de publicación.

## Qué hace

### Workspace

- Analiza el proyecto sin ejecutar nada: Node, Next.js y React, módulos de aplicaciones Android con sus variantes, bases de Compose y archivos SQLite. Con varias carpetas abiertas, analiza cada una.
- Genera un borrador de `vivativo.yaml` para que lo revises. El esquema incluido valida `vivativo.json` en el editor, y `vivativo.yaml` con la extensión YAML de Red Hat.
- Arranca los servicios según sus dependencias, espera que estén realmente listos, reinicia con límite los que se caen y detiene solo lo que inició.
- En Windows funcionan `npm`, `pnpm` y `yarn` sin usar la consola. En Go, si falla la compilación sigue corriendo la versión anterior.
- Las migraciones piden su propia confirmación.
- Registros por servicio y un informe de diagnóstico con los secretos ocultos.

### Android

- Doctor, que explica cada problema y cómo resolverlo.
- Creación e inicio de emuladores, también con un perfil liviano.
- Compilación, instalación y apertura, con el motivo si Android rechaza el paquete y la traza si la app se cierra.
- Registros de la app, en foto o en vivo. Capturas en VS Code o guardadas en la galería del emulador.
- Vista en vivo experimental dentro de VS Code, con toque, rueda, escritura con tildes y ñ, y teclas de navegación. Usa el servidor oficial de scrcpy 5.0.1 que vos descargás. Como alternativa puede abrir tu cliente scrcpy.

### Datos y recarga

- Docker Compose con registros, detalle de fallos y descarga de imágenes solo si la aprobás.
- Comprobación autenticada de PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey y SQL Server, con las credenciales en el almacén seguro de VS Code.
- Inspección de la estructura en solo lectura, también de SQLite.
- Recarga inteligente por servicio, que se puede pausar. En Android recompila y reinstala la app de depuración; si falla, queda la versión anterior.
- Vista web dentro de VS Code o en el navegador.

El **Panel de control** se abre desde la barra de actividades y se puede sacar a una ventana propia. Recomienda el próximo paso, agrupa las acciones en Proyecto, Android, Bases de datos y Ayuda, e indica por qué una acción no está disponible. La interfaz está en español, inglés y portugués de Brasil: sigue el idioma de VS Code o lo elegís en el panel (`vivativo.language`).

## Requisitos

VS Code de escritorio 1.99 o posterior, en Windows x64, Linux o macOS (macOS sin verificar). Para Android: SDK, un JDK y las herramientas de línea de comandos. Para la vista en vivo, el archivo del servidor [scrcpy 5.0.1](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1). Para contenedores, Docker local.

## Primeros pasos

1. Instalá el VSIX: `code --install-extension vivativo-<version>.vsix`.
2. Ejecutá **Escanear workspace** y después **Generar borrador de manifiesto**.
3. Revisá los comandos, agregá las comprobaciones de disponibilidad y guardalo como `vivativo.yaml`.
4. Ejecutá **Revisar plan de ejecución** y después **Iniciar workspace**.

Los ejemplos de configuración están en el [README en inglés](../README.md#configuration) y en la [guía de bases de datos](database-management.md).

## Seguridad

Funciona en tu equipo y no tiene telemetría. Para ejecutar algo necesita Confianza del Workspace y tu aprobación. No detiene programas ajenos, no borra emuladores ni volúmenes, no desinstala aplicaciones, no acepta licencias ni descarga componentes de Android o scrcpy. El código que aprobás se ejecuta con tus permisos. Consultá la [política de seguridad](../SECURITY.md).

Desarrollado por Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). Licencia [MIT](../LICENSE).
