# Changelog

## 0.2.1 — 2026-12-06

- Security: minimatch 11.0.10 fixes GHSA-3924-r96c-gp9w (low), which stopped the 0.2.0 release at the dependency audit. 0.2.0 was never published; this version carries its MCP server.

## 0.2.0 — 2026-12-06

- MCP server for AI agents: Lola in the ArmotuSitio IDE, Claude Code, Codex and any MCP client can check the Android setup (`vivativo_check_android_setup`) and list devices and installed emulators (`vivativo_list_devices`). Both tools only read. Start it with `node dist/mcp.mjs mcp` from the extension folder.

## 0.1.1 — 2026-11-29

- Vivativo is no longer marked as a preview in the stores. Features are the same as in 0.1.0; the live screen is still experimental and the known limitations still apply.

## 0.1.0 — 2026-11-29

First preview release.

### The panel

- One Control Panel that shows where your project is, recommends the next step and says why an action is not available yet. Stop stays available while something else is in progress.
- Results open as readable pages: project analysis, execution plan, computer check, Android images and emulators.
- English, Spanish and Brazilian Portuguese, following VS Code or chosen in the panel.

### Project

- Analyzes a project without running it and drafts `vivativo.yaml`, validated by a bundled schema.
- Starts services in dependency order after you approve what will run, waits for real readiness, restarts crashed services within a limit and stops only what it started. Migrations ask for their own confirmation.
- Automatic reload per service, web preview inside VS Code, logs per service and a redacted diagnostics report.
- `npm`, `pnpm` and `yarn` launchers work on Windows without a command shell.

### Android

- Computer check with the fix for each problem, emulator creation and startup, Gradle build, install and launch with the reason of a rejected installation or a crash.
- Application messages, screenshots in VS Code or in the emulator's gallery, and optional auto-update of the debug app.
- Experimental live screen inside VS Code with touch, wheel and typing, using the scrcpy 5.0.1 server you provide, or your own scrcpy client.

### Databases

- Authenticated readiness for PostgreSQL, MySQL, MariaDB, MongoDB, Redis, Valkey and SQL Server, with credentials in VS Code Secret Storage.
- Docker Compose services, image download only after approval, and a read-only structure view that also reads SQLite files.

### Known limitations

SQL Server against a real server, an external scrcpy client, builds of large real-world Gradle projects, macOS, high-contrast themes and screen readers are not verified. Remote windows are not supported.
