<p align="center">
  <img src="assets/brand/vivativo-mark.svg" width="112" alt="Vivativo">
</p>

<h1 align="center">Vivativo</h1>
<p align="center"><strong>One workspace. Every service. Live.</strong></p>
<p align="center">The Android development companion for VS Code.</p>
<p align="center">by <a href="https://armotusitio.com.ar">ArmoTuSitio</a></p>

<p align="center">
  <a href="#what-it-does">Features</a> · <a href="#getting-started">Getting started</a> · <a href="#configuration">Configuration</a> · <a href="#security">Security</a> · <a href="#status">Status</a> · <a href="docs/README_ES.md">Español</a>
</p>

![Vivativo brand banner — conceptual illustration](assets/brand/vivativo-banner.svg)

> **Unreleased.** Vivativo is not published and has no stable version. The features below exist and are tested as described in [Status](#status); pilot acceptance and release approval are pending.

Vivativo turns a VS Code workspace into a running Android development environment. It coordinates the Android SDK, ADB, Gradle, Docker and your databases instead of replacing them, and it never runs anything you have not reviewed.

## What it does

### Workspace

- Scans without executing anything: Node, Next.js and React with their package manager, Android application modules with candidate variants, Compose databases and SQLite files. Every folder of a multi-root window is scanned.
- Drafts `vivativo.yaml` for you to review. The bundled schema validates `vivativo.json`, and `vivativo.yaml` with the Red Hat YAML extension.
- Starts services in dependency order, up to four at a time, waits for real readiness (HTTP, TCP, command or authenticated database), restarts crashed services within a limit and stops only what it started.
- `npm`, `pnpm` and `yarn` work on Windows without a command shell. Go services keep the previous binary when a rebuild fails.
- Migration jobs always ask for their own confirmation.
- Correlated logs per service, optional rotating log files and a redacted diagnostics report.

### Android

- Doctor that explains each problem and what to do.
- Create emulators from installed images, boot them (also with a light profile) and select one explicitly.
- Build with Gradle, install and launch, with the reason when Android rejects a package and the stack trace when the app crashes on start.
- Application logs as a snapshot or live. Screenshots shown in VS Code or saved in the emulator's gallery folder.
- Experimental Live View inside VS Code with touch, wheel, typing (including Spanish and Portuguese accents) and navigation keys, standard or light quality. It uses the official scrcpy 5.0.1 server that you provide. An external scrcpy client you installed is available as a fallback.

### Data and reload

- Docker Compose services, with logs, failure detail and image download only after you approve it.
- Authenticated readiness for PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey and SQL Server, with credentials in VS Code Secret Storage.
- Read-only structure inspection, including SQLite files.
- Smart Reload: native HMR is left alone, managed services restart selectively and can be paused one by one, and Android rebuilds and reinstalls the debug app. A failed build keeps the previous version running.
- Web preview inside VS Code, or in the browser when the page does not allow embedding.

The **Control Panel**, opened from the Activity Bar, gathers all of this in an editor tab that can be moved to its own window. It recommends the next step, groups actions into Project, Android, Databases and Help, and says why an action is unavailable. It shows services, emulators, active screen views and the computer's memory and CPU. The interface is available in English, Spanish and Brazilian Portuguese: it follows VS Code, or you choose it in the panel (`vivativo.language`).

## Requirements

- Desktop VS Code 1.99 or later with a local workspace.
- Windows x64, Linux or macOS. macOS is not verified.
- For Android: SDK with platform tools and emulator, a JDK, and the command-line tools to create emulators.
- For Live View: the [scrcpy 5.0.1](https://github.com/Genymobile/scrcpy/releases/tag/v5.0.1) server file.
- For containers: a local Docker engine.

## Getting started

Each pull request run attaches a **vivativo-vsix** artifact to the Windows integration job. Download it, unzip it and install it with `code --install-extension vivativo-<version>.vsix`.

To work on the extension you need Node.js 22+ and pnpm 10.11.0:

```bash
git clone https://github.com/Drako01/vivativo.git
cd vivativo
pnpm install --frozen-lockfile
pnpm verify:pr
```

Open the repository in VS Code and press F5.

In your project:

1. **Analyze project**, then **Create configuration**.
2. Review the commands, add real readiness probes and save the file as `vivativo.yaml`.
3. **Preview what will run**, then **Start project** and approve.
4. **Stop** ends only what Vivativo started.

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

Other options:

| Need                     | Setting                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------- |
| Restart after crashes    | `restart: { maxRetries: 3, backoffMs: 1000 }`                                      |
| Readiness by command     | `health: { type: command, exec: { file: pg_isready, args: [] } }`                  |
| Go build-then-swap       | `adapter: go` with `go: { package: ./cmd/server }`; `timeoutMs` also limits builds |
| Data changing job        | `kind: job` and `migration: true`                                                  |
| Next.js                  | `adapter: nextjs` with `watch: { strategy: native-hmr }`                           |
| Containers and databases | see [database management](docs/database-management.md)                             |

On Windows, use a native executable or an npm-generated launcher such as `npm` or `pnpm`; plan review shows the exact `node.exe` and script. Other batch files are not run. The user setting `vivativo.logs.writeToFile` keeps up to five 1 MB log files.

## Security

Vivativo works locally and has no telemetry. Execution needs Workspace Trust and approval of the reviewed plan, which is checked again before each effect. It does not stop other programs, wipe emulators, remove volumes, uninstall applications, accept licences or download SDK components or scrcpy.

Approved code runs with your permissions: Vivativo is not a sandbox. Redaction is best effort. Read [SECURITY.md](SECURITY.md), the [security model](docs/architecture/ADR-004.md) and the [threat model](docs/security/threat-model.md), and report vulnerabilities privately.

## Status

[ROADMAP](ROADMAP.md) records each deliverable of the [acceptance criteria](docs/ACCEPTANCE.md) with its evidence.

| Check                                    | What it covers                                                                               | Where it runs         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------- | --------------------- |
| `pnpm verify:fast`                       | Formatting, lint, types and unit tests                                                       | CI                    |
| `pnpm test:integration`                  | Real processes, ownership, Go, `npm` and `pnpm` scripts                                      | CI, Windows and Linux |
| `pnpm test:databases`                    | Six real database engines and Compose with persistent data                                   | CI, Linux             |
| `pnpm test:extension`                    | Activation, commands, web preview and Restricted Mode in VS Code 1.99.0                      | CI, Windows and Linux |
| `pnpm package:vsix` and `pnpm test:vsix` | Package contents and clean install                                                           | CI, Windows           |
| `pnpm test:android`                      | Emulator creation, deployment, crash detection, logs, input, rotation, Live View and cleanup | Manual, Windows       |
| `pnpm audit:release`, `pnpm benchmark`   | Bundled licences, component inventory and performance budgets                                | CI, Linux             |

Not verified: SQL Server against a real server, a real external scrcpy client, builds of real Gradle projects, dialogs and pickers by hand, macOS, and the [project pilots](docs/pilots/README.md).

## Development

Contributions follow [CONTRIBUTING](CONTRIBUTING.md) and [AGENTS](AGENTS.md); publishing follows the [release guide](docs/RELEASE.md) (in Spanish). The TypeScript monorepo separates contracts, scanning, orchestration, runtime adapters, Android tooling, the device bridge and the VS Code extension; the core does not import VS Code APIs. Decisions are recorded in [docs/architecture](docs/architecture).

The sources of the website, including the privacy and legal pages, are in [site](site/README.md).

## Brand and license

Editable brand assets are in [assets/brand](assets/brand) with their [guide](docs/brand/README.md); concept art is not a screenshot of the application.

[MIT](LICENSE) © Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). Third-party notices are in [THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md). Android is a trademark of Google LLC and Visual Studio Code of Microsoft Corporation; Vivativo is not affiliated with them.
