<p align="center">
  <img src="assets/brand/vivativo-mark.svg" width="112" alt="Vivativo">
</p>

<h1 align="center">Vivativo</h1>
<p align="center"><strong>One workspace. Every service. Live.</strong></p>
<p align="center">Your ultimate Android development companion for VS Code.</p>
<p align="center">by <a href="https://armotusitio.com.ar">ArmoTuSitio</a></p>

<p align="center">
  <a href="#what-is-vivativo">Overview</a> · <a href="#current-capabilities">Status</a> · <a href="#getting-started">Development setup</a> · <a href="#security">Security</a> · <a href="docs/README_ES.md">Español</a>
</p>

![Vivativo brand banner — conceptual illustration](assets/brand/vivativo-banner.svg)

> **Unreleased development candidate.** This repository is not yet a production-ready Android IDE companion. Android live streaming, safe managed Windows execution, full database lifecycle and end-to-end pilots are acceptance gates, not currently verified capabilities.

## What is Vivativo?

Vivativo aims to turn a VS Code workspace into a live, executable Android development environment. Rather than replacing Android SDK, Gradle, ADB, Docker or database engines, it orchestrates the tools already used by a project.

The intended workflow is: open a project, review its execution plan, start authorized services in dependency order, see the Android application inside VS Code, edit code and refresh only what changed.

## Current capabilities

- Bounded, read-only workspace scanner for Node/Next/React and other project manifests.
- Package manager detection and reviewable, unsaved YAML configuration drafts.
- Strict YAML/JSON validation, dependency ordering and session-based command approval.
- Local HTTP/TCP readiness and basic process lifecycle on POSIX; Linux/Windows integration fixtures exist.
- Explicit selection of a running Android emulator and installation of an existing single APK using Gradle metadata.
- Read-only inventory and compatibility filtering of installed Android system images.
- Selective restart, bounded logs and reload coalescing.
- Experimental Android Live View with read-only and explicitly approved touch modes using an explicitly supplied, hash-verified scrcpy 5.0.1 server; playback and input were verified with a headless API 35 emulator on Windows (see ADR-005).
- Explicit Gradle assemble plan review and cancellable wrapper execution on POSIX and Windows x64 with the verified native supervisor.
- Explicit, bounded Android application Logcat snapshots for a selected running emulator and application PID.
- Detection of PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey, SQL Server and SQLite evidence. External database TCP attachment is deliberately not authenticated readiness.

The complete contract and verified status are tracked in [ROADMAP](ROADMAP.md) and [acceptance criteria](docs/ACCEPTANCE.md). No claim of real interactive Android streaming or platform-wide compatibility is made yet.

## Getting started

Requirements for development: Node.js 22+, pnpm 10.11.0, VS Code 1.99+, and optionally Android SDK/JDK for device work. Existing services must be explicitly authorized. Managed Windows x64 services require the verified native helper. Native executables and Node launchers such as `npm` and `pnpm` are supported; other batch files are not.

```bash
git clone https://github.com/Drako01/vivativo.git
cd vivativo
pnpm install --frozen-lockfile
pnpm verify:pr
```

Open the repository in VS Code and press F5. In the development host, open a disposable fixture, such as `fixtures/http`. Use the Vivativo Activity Bar or command palette.

1. Scan Workspace or Generate Manifest Draft.
2. Review the proposed commands and add the actual readiness probes.
3. Review Execution Plan and explicitly approve Start Workspace.
4. Inspect the service state and stop only owned resources.

Use Select Device / Android Doctor to select an existing emulator. Deploy Android APK accepts an explicitly chosen Gradle `output-metadata.json`. Use Build Android with Gradle to review a separate assemble plan (POSIX or a Windows x64 development build with the native supervisor). Interactive streaming remains pending; the scrcpy protocol is pinned and its H.264 framing is implemented with synthetic tests.

## Example manifest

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

See [database management](docs/database-management.md) for engine evidence, external attachment and planned authenticated health. A database dependency is not proof of a running or healthy instance.

The Navigate Selected Android Emulator command sends an individually approved Back, Home or Recent Apps key through ADB. Live View also offers an explicitly approved single-pointer touch mode; touch input was verified on a headless emulator; manual acceptance is pending.

## Control Panel

Click the Vivativo Activity Bar icon to open the full Control Panel in the editor area. The sidebar is only a launcher; a single central tab contains workspace actions, Android lifecycle, Live View and service status. Use Open Control Panel from the command palette as an alternative. Existing trust and approval requirements remain active.

## Product direction

- Android lifecycle: SDK/JDK discovery, AVD creation, Gradle build, install and interactive Live View.
- Smart Reload: native HMR or selective rebuild/redeploy, with data preservation.
- Full-stack orchestration: backend, web frontend, databases, containers and migration jobs.
- Local-first development: explicit trust, resource ownership, no mandatory account or telemetry.
- Real pilots: Rumbelia first, followed by Virelua, RedEvent and ArmoTuSitio.

## Architecture and quality

The TypeScript monorepo separates contracts, scanning, orchestration, runtime adapters, Android tooling and the VS Code extension. The core does not import VS Code APIs. pnpm uses a frozen lockfile; Prettier, ESLint, strict TypeScript, unit tests, integration tests and build run in CI.

Engineering and evidence are governed by [AGENTS](AGENTS.md), [CONTRIBUTING](CONTRIBUTING.md), [acceptance criteria](docs/ACCEPTANCE.md) and [ROADMAP](ROADMAP.md). Saturivo is the engineering reference; the planned quality standard includes real Extension Host tests, measured coverage, immutable-SHA evidence and VSIX/SBOM/license verification.

## Security

Vivativo is local-first and has no built-in telemetry. Workspace Trust and explicit plan approval are required before execution. Never implicitly execute detected scripts, kill unrelated processes, wipe an AVD or delete database volumes. Only use authorized local development resources. Redaction is best effort; do not share credentials or sensitive logs.

Read the [security policy](SECURITY.md). Report vulnerabilities privately.

## Brand and distribution

Original vector assets, design tokens and the visual identity guide are in [assets/brand](assets/brand) and [brand documentation](docs/brand/README.md). Visual concepts are not screenshots of a verified application.

The target distribution is VSIX, Visual Studio Marketplace and Open VSX. Publication is not authorized by this README. The repository currently uses [MIT](LICENSE); publisher and release approval remain pending.

Developed by Alejandro Daniel Di Stefano / [ArmoTuSitio.com.ar](https://armotusitio.com.ar). The website sources, including the legal and privacy pages, are in [site](site/README.md).

The Control Panel also offers Open floating window using VS Code's native editor-window command. Dragging the tab or using its Move into New Window menu are alternatives. Reopening the launcher reveals the existing panel. Actual floating-window behavior and state continuity require Extension Host verification.

Interactive Live View includes Back, Home, Recent Apps, Enter and Backspace controls. Focus the Canvas for Escape (Back), Enter and Backspace shortcuts. Arbitrary text and clipboard remain disabled; the Home key was verified on a headless emulator; manual acceptance of the buttons is pending.

Live View displays local Canvas rendering rate and writes aggregate packet/acknowledgement metrics to the Vivativo output channel. Known transport endings can offer an explicit retry with fresh approval; uncertain cleanup and integrity failures do not. Metrics are not end-to-end Android latency or release benchmark evidence.

## Smart Reload

The workspace toggle serializes managed service restarts and delegates native HMR. Sensitive configuration changes pause reload. Android Smart Reload separately reviews a specific Gradle debug assemble task and existing matching APK metadata, then watches that module's source on POSIX or a Windows x64 development build. It builds before installing with install -r, revalidates the reviewed plan and emulator, and pauses on failure. Windows requires the packaged, hash-verified native supervisor. This is not Android hot-swap; app relaunch and real device acceptance remain pending.

A Windows native Job Object supervisor is under development. Its isolated integration fixture exercises process-tree ownership and argument handling. The Windows x64 development build compiles the supervisor with the installed .NET Framework compiler and binds its SHA-256 to the bundle. Gradle, Android Smart Reload and managed native-executable services use it. General batch files remain unsupported. Actual Android acceptance and VSIX release provenance remain pending.

For Windows x64 managed services, use a reviewed absolute executable path or a bare executable name resolved from absolute PATH entries. The resolved executable identity is displayed during plan review. No implicit working-directory lookup or shell fallback is used. For `npm`, `pnpm`, `yarn` and other npm-generated launchers, Vivativo runs `node.exe` with the script the launcher points to; plan review shows both. Other batch files are not run.

Boot Installed AVD now offers explicit managed or external ownership. Managed boot uses the native Windows x64 supervisor or POSIX process group, streams startup diagnostics and closes only its owned emulator on Stop Workspace or deactivation. External boot remains unmanaged. No data wipe or AVD deletion is requested. Real emulator lifecycle acceptance remains pending.

Live View offers 2, 10 or 30 minute approved sessions. The host allows a brief graceful shutdown before stopping its owned ADB launcher. Actual long-session and external interactive fallback acceptance remain pending.

The Control Panel can capture one explicitly approved Android screen image through ADB. Eligible Live View failures also offer this read-only diagnostic fallback. It requires no WebCodecs and does not record to disk. An external interactive fallback remains pending.

Interactive Live View supports focused printable ASCII typing, arrow keys and forward delete without clipboard access. IME, paste and modifier shortcuts are not enabled. ASCII typing was verified on a headless emulator; manual keyboard acceptance is pending.

Android Smart Reload accepts optional comma-separated Gradle module paths such as `core/ui,feature/login`. Reviewed modules must have source and build metadata; their changes rebuild the same approved debug APK. This is explicit dependency selection, not automatic Gradle graph discovery or Compose Hot Reload.

Declared **Docker Compose** services start with `up --wait`; Stop Workspace stops only what Vivativo started and keeps containers and volumes.

**Manage Database Credentials** keeps per-workspace database credentials in VS Code Secret Storage, bound to the declared local endpoint. PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey and SQL Server attachments use them to prove readiness with an authenticated check (SQL Server is not yet verified against a real server). See [database management](docs/database-management.md).

**Export Diagnostics** opens a redacted report of service states and recent logs as an unsaved document for you to review before sharing.

A managed service may add `restart: { maxRetries: 3, backoffMs: 1000 }` to be restarted after a crash with bounded exponential backoff. It is off by default.

Managed services can check readiness with `health: { type: command, exec: { file: pg_isready, args: [] } }`. Only the exit status is used, and the command is part of the approved plan.

Go services can use build-then-swap:

```yaml
api:
  adapter: go
  cwd: backend
  go: { package: ./cmd/server }
  timeoutMs: 180000
  health: { type: http, url: "http://127.0.0.1:8080/healthz" }
  watch: { strategy: restart, include: ["**/*.go"] }
```

A failed rebuild keeps the previous version running. `timeoutMs` also limits each build.

Mark data-changing jobs with `kind: job` and `migration: true`. Vivativo asks for a separate confirmation before each run, and services that depend on `completed` wait for it.

## Try a build

Every pull request run attaches a **vivativo-vsix** artifact to the Windows integration job. Download it from the run page, unzip it and install it with `code --install-extension vivativo-<version>.vsix`. To build it locally on Windows x64, run `pnpm package:vsix`. These are unreleased development builds.

Android Smart Reload suggests dependency modules found in Gradle build scripts. Type-safe `projects.*` accessors and dependencies added by convention plugins are not detected; add those by hand.

**Create AVD** builds an emulator from a system image you already installed. It needs the Android command-line tools and a JDK, never overwrites an existing AVD and never downloads anything.

**Save Screenshot on Emulator** stores a PNG in the emulator's `Pictures/Vivativo` folder, where its gallery apps can open it. Existing files are never replaced.

Interactive Live View scrolls with the mouse wheel and types Spanish and Portuguese accented letters, including `ñ`. `ç`, `¿`, `¡` and emoji cannot be typed.

When Android rejects an installation or the application crashes on launch, Vivativo says why and prints the redacted stack trace. It never uninstalls or downgrades to work around a rejection.

**Run Doctor** checks the Android toolchain and explains each problem. **Start or Stop Live Android App Log** streams a running application's log into its own output channel.

Service logs carry time, order, service and launch attempt; **Open Service Logs** shows one or all of them. The user setting `vivativo.logs.writeToFile` keeps up to five 1 MB files.

Smart Reload can be paused per service and shows reload times. A failed Android build keeps the previous app on the emulator and keeps watching.

**Open Web Preview** shows a local web app inside VS Code, and offers the browser when the page does not allow being embedded.

If the embedded view does not work for you, **Open or Close External scrcpy Viewer** runs the scrcpy client you installed.

VS Code validates `vivativo.json` against the bundled schema; for `vivativo.yaml` a YAML extension such as Red Hat YAML applies it.

Build and Android Smart Reload offer the assemble tasks found in your Gradle modules. In a multi-root window every folder is scanned separately; one workspace session runs at a time.

If a Compose image is missing, **Download Compose Image** shows its name and downloads it only after you approve.

The Control Panel shows services with their dependencies and failures, emulators, active screen views and the computer's memory and CPU. Under load, light emulator and video profiles are suggested first.

**Inspect Database Structure** lists table or collection names, including SQLite files, without reading any record.
