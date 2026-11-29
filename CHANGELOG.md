# Changelog

## 0.1.0 — Unreleased

Initial implementation of manifest validation, bounded scanner, lifecycle foundation, explicit plan review, service view, local probes, Android SDK discovery and reload classification.

Manage Database Credentials stores, replaces and removes per-workspace database credentials in VS Code Secret Storage, bound to the declared engine, loopback host and port.

PostgreSQL and PostGIS attachments with a stored credential become ready only after an authenticated query, which unblocks healthy dependencies.

Redis and Valkey attachments support authenticated readiness with `AUTH` and `PING`.

MySQL and MariaDB attachments support authenticated readiness with an authenticated `SELECT 1`.

The `docker-compose` adapter starts declared services on a local engine and stops only what it started, keeping containers and volumes. It requires a `compose` block with `file` and `service`.

Generate Manifest Draft proposes Compose database services and, when the published port is unambiguous, their readiness attachments.

MongoDB attachments support authenticated readiness with `ping`.

SQL Server attachments support authenticated readiness with SQL authentication.

Export Diagnostics opens a redacted, allowlisted report; log redaction covers more credential formats.

Managed services can opt into bounded crash restarts with exponential backoff.

Added command readiness checks for managed services.

Independent services start in parallel, up to four at a time.

Go services can build first and swap the running binary only after a successful build.

Migration jobs require explicit confirmation and block dependents when declined or failed.

Android Smart Reload suggests dependency modules from Gradle build scripts.

Create AVD from installed system images, without overwriting or downloading. Detect `android-37.0` style system images.

Save screenshots in the emulator's Pictures/Vivativo folder.

Embedded Android video verified on a real emulator; opt-in `pnpm test:android` acceptance suite.

Live View mouse wheel scrolling and accented typing; AltGr characters are no longer discarded.

Errors show a localized explanation and next step.

Static website with product, privacy, legal, license, security and support pages for vivativo.armotusitio.com.ar. MIT confirmed as the project license.

Explains Android installation rejections and detects crashes at launch.

Android Doctor with explained checks and a live application log.

Fixes `npm`, `pnpm` and `yarn` services on Windows, which previously could not start.

Correlated service logs with optional rotating files.

Per service reload pause and timings; failed Android builds no longer stop Smart Reload.

Web preview inside VS Code with browser fallback.

External scrcpy viewer fallback; stream reports include bitrate and extension host cost.

Live View no longer forwards a local port.

Editor validation for the Vivativo configuration.

Detects Android application modules and variants; clearer multi-root identities.

Compose logs, failure detail, approved image download and tracking of included files.

All dialogs and messages are available in English, Spanish and Brazilian Portuguese.

Richer Control Panel, resource figures and light emulator and video profiles.

Read-only inspection of database and SQLite structure.

Component inventory, licence audit and performance budgets; fixes a `minimatch` advisory.

Documentation rewritten to describe the current behavior.

Vivativo can be shown in Spanish, English or Brazilian Portuguese through its own language selector.

The Control Panel was redesigned: a recommended next step with progress, tabs by goal, plain names with icons, reasons for unavailable actions, and Stop available while another action runs.

Website redesigned to match the new Control Panel: product drawing, areas by goal, three stages and frequent questions.

Commands, notices, errors and guides use the same names as the Control Panel in the three languages.

A manual publishing workflow for the Visual Studio Marketplace and Open VSX was added; nothing is published.

Website styles and script are addressed by content hash, so a cached copy cannot style a newer page.

The extension identifier is now `armotusitio.vivativo`, the publisher of the owner's other extensions.

Project analysis, execution plan, computer check, Android images, emulator list and build plans open as readable pages instead of raw data.

Live screen, web preview and snapshot share the Control Panel design.

Choosing an emulator shows a notice instead of the output, the status bar says idle after stopping, and the live screen approval mentions accented typing.

Lists say what is being chosen, errors offer a button that leads to the fix, a finished build offers to install the app, and the sidebar no longer closes itself.

The README and the website show real captures of the extension, and the README is written for the store page; development notes moved to docs/DEVELOPMENT.md.
