# Vivativo

**One workspace. Every service. Live.**

The Android development companion for VS Code. Start your backend, website, containers and databases in the right order, work with your Android emulator and see what is happening, all from one panel that tells you what to do next. Nothing runs until you have seen it and approved it.

[Español](docs/README_ES.md) · [Website](https://vivativo.armotusitio.com.ar) · [Report a problem](https://github.com/Drako01/vivativo/issues)

> **Preview release.** Vivativo is young. The live screen is experimental and some setups are not verified yet: see [Known limitations](#known-limitations).

![The Vivativo Control Panel with a sample project running](assets/screenshots/en/running.png)

## Always know what to do next

The Control Panel shows where your project is — set up, start, running — and recommends one step. Actions are grouped by what you want to do, each one says in plain words what it does, and anything you cannot use yet tells you why. **Stop** stays available while other work is in progress.

![The panel recommending to start the project](assets/screenshots/en/ready.png)

## See everything before it runs

Review every command with each argument, the order, how each service is known to be ready, and the jobs that change data. You approve it, and Vivativo asks again if something relevant changes.

![The execution plan of a sample project](assets/screenshots/en/plan.png)

## Your website, next to your code

![The web preview beside the Control Panel](assets/screenshots/en/web.png)

## Your emulator inside VS Code (experimental)

Watch and touch the Android emulator in an editor tab, with Back, Home and Recents, scrolling and typing. It uses the official [scrcpy 5.0.1](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1) server file, which you download and choose.

![The live screen showing the settings of an Android emulator](assets/screenshots/en/live.png)

## Features

### Project

- Analyzes your project without running anything: Node.js, Next.js, React, Android app modules, Docker Compose databases and SQLite files.
- Drafts `vivativo.yaml` for you to review, then starts services in dependency order and waits until each one is really ready.
- Restarts what changed when you save, restarts crashed services within a limit and stops only what it started.
- `npm`, `pnpm` and `yarn` work on Windows without a command shell.
- Logs per service, and a redacted diagnostics report.

### Android

- Checks your computer and explains how to fix each problem.
- Creates and starts emulators without overwriting the ones you have.
- Builds with Gradle, installs and opens your app, and tells you why when installation is rejected or the app crashes on start.
- App messages, live or recent, and screenshots in VS Code or in the emulator's gallery.
- Optional auto-update: rebuild and reinstall the debug app when you save.

### Databases

- Real authenticated readiness checks for PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey and SQL Server.
- Read-only structure view, also for SQLite. No records are read.
- Passwords are kept in VS Code Secret Storage.
- Docker Compose services, downloading images only after you approve them.

The interface is available in **English, Spanish and Brazilian Portuguese**: it follows VS Code, or you choose it in the panel (`vivativo.language`). Command Palette names follow the VS Code display language.

## Getting started

1. Install **Vivativo** (publisher `armotusitio`) from the Extensions view.
2. Open your project folder and click the Vivativo icon in the Activity Bar.
3. **Create configuration**: review the draft, add readiness checks and save it as `vivativo.yaml`.
4. **Start project**: read what will run and approve it.
5. **Stop** ends only what Vivativo started.

## Configuration

```yaml
version: 1
workspace:
  name: HTTP fixture
  defaultProfile: dev
profiles:
  dev:
    services: [api]
services:
  api:
    adapter: command
    cwd: .
    exec:
      file: node
      args: [./server.cjs]
    health:
      type: http
      url: http://127.0.0.1:18765/readyz
    watch:
      strategy: restart
      include: ["server.cjs"]
```

A profile lists every service it runs, including the ones others depend on.

| Need                     | Setting                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------- |
| Restart after crashes    | `restart: { maxRetries: 3, backoffMs: 1000 }`                                      |
| Readiness by command     | `health: { type: command, exec: { file: pg_isready, args: [] } }`                  |
| Go build-then-swap       | `adapter: go` with `go: { package: ./cmd/server }`; `timeoutMs` also limits builds |
| Data changing job        | `kind: job` and `migration: true`                                                  |
| Next.js                  | `adapter: nextjs` with `watch: { strategy: native-hmr }`                           |
| Containers and databases | see [database management](docs/database-management.md)                             |

The bundled schema validates `vivativo.json`, and `vivativo.yaml` with the Red Hat YAML extension. On Windows, use a native executable or an npm-generated launcher such as `npm` or `pnpm`; other batch files are not run. The setting `vivativo.logs.writeToFile` keeps up to five 1 MB log files.

## Requirements

- Desktop VS Code 1.99 or later with a local folder.
- Windows x64, Linux or macOS. macOS is not verified.
- For Android: SDK with platform tools and emulator, a JDK, and the command-line tools to create emulators.
- For the live screen: the scrcpy 5.0.1 server file.
- For containers: a local Docker engine.

Vivativo coordinates these tools; it does not replace or install them.

## Privacy and security

Vivativo works on your computer and has no accounts or telemetry. Running anything needs Workspace Trust and your approval of what you reviewed. It does not stop other programs, wipe emulators, remove volumes, uninstall applications, accept licences or download Android components or scrcpy.

Approved code runs with your permissions: Vivativo is not a sandbox, and hiding secrets in logs is best effort. Read the [security policy](SECURITY.md), the [security model](docs/architecture/ADR-004.md) and the [threat model](docs/security/threat-model.md), and report vulnerabilities privately.

## Known limitations

- The live screen is experimental.
- Not verified yet: SQL Server against a real server, a real external scrcpy client, builds of large real-world Gradle projects, macOS, high-contrast themes and screen readers.
- Remote windows (SSH, WSL, Dev Containers) are not supported.

The screenshots show Vivativo 0.1.0 in VS Code with a sample project and a temporary emulator.

## License

[MIT](LICENSE) © Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). [Third-party notices](THIRD_PARTY_NOTICES.md). Android is a trademark of Google LLC and Visual Studio Code of Microsoft Corporation; Vivativo is not affiliated with them.

Contributing? See the [development guide](docs/DEVELOPMENT.md).
