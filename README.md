# Vivativo

**One workspace. Every service. Live.**

Universal Live Development Environment for Visual Studio Code, by Alejandro Daniel Di Stefano / ArmoTuSitio.com.ar.

Internal development version 0.1.0; not a release. Open the repository with VS Code, install Node 22 and pnpm 10.11.0, run `pnpm install`, `pnpm format`, `pnpm verify:pr`, then F5. In the Extension Development Host open `fixtures/http`, scan, review, and start. Managed execution is intentionally disabled on Windows until process-tree ownership is verified. Linux/macOS support is not yet certified. Stop before changing profile. No auto-start, no telemetry, no publication.

The first implementation supports declarative loopback HTTP/TCP health, process execution on POSIX, read-only discovery, explicit review, service tree, selective restart and a browser fallback. Android SDK discovery is not Android Live View. See ROADMAP for pending acceptance.

The existing repository MIT license is retained; Apache-2.0 and publisher availability require owner review.

Android development increment: run Select Device / Android Doctor, approve ADB inventory, pick an emulator, then Deploy Android APK and select Gradle output-metadata.json. Only an existing, explicitly selected emulator and one APK are supported. No embedded stream or automatic Gradle build yet. Never select an emulator belonging to another workspace without authorization.
