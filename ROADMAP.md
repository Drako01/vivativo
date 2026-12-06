# Roadmap — master plan A01–J08

`verified` means the recorded acceptance check passed. `implemented` indicates code exists with its automated evidence, not full acceptance. No release gates have passed. Every deliverable from A to I has its code, except the pilots (I03–I05) and publication (I08), which need the owner. The sections below are a history: later sections supersede earlier statements. Acceptance criteria: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md). Full source specification: owner-supplied VIVATIVO_PLAN_MAESTRO_DESARROLLO.md.

| ID  | State       |
| --- | ----------- |
| A01 | verified    |
| A02 | verified    |
| A03 | implemented |
| A04 | verified    |
| A05 | implemented |
| A06 | implemented |
| A07 | verified    |
| A08 | implemented |
| B01 | implemented |
| B02 | implemented |
| B03 | implemented |
| B04 | implemented |
| B05 | implemented |
| B06 | implemented |
| B07 | implemented |
| B08 | implemented |
| C01 | implemented |
| C02 | implemented |
| C03 | implemented |
| C04 | implemented |
| C05 | implemented |
| C06 | verified    |
| C07 | verified    |
| C08 | implemented |
| D01 | verified    |
| D02 | implemented |
| D03 | verified    |
| D04 | verified    |
| D05 | implemented |
| D06 | implemented |
| D07 | implemented |
| D08 | implemented |
| E01 | implemented |
| E02 | implemented |
| E03 | implemented |
| E04 | implemented |
| E05 | implemented |
| E06 | implemented |
| E07 | verified    |
| E08 | implemented |
| F01 | verified    |
| F02 | verified    |
| F03 | implemented |
| F04 | implemented |
| F05 | implemented |
| F06 | implemented |
| F07 | implemented |
| F08 | implemented |
| G01 | implemented |
| G02 | implemented |
| G03 | implemented |
| G04 | implemented |
| G05 | implemented |
| G06 | implemented |
| G07 | implemented |
| G08 | implemented |
| H01 | implemented |
| H02 | implemented |
| H03 | implemented |
| H04 | verified    |
| H05 | implemented |
| H06 | verified    |
| H07 | implemented |
| H08 | implemented |
| I01 | implemented |
| I02 | verified    |
| I03 | planned     |
| I04 | planned     |
| I05 | planned     |
| I06 | implemented |
| I07 | verified    |
| I08 | planned     |
| J01 | planned     |
| J02 | planned     |
| J03 | planned     |
| J04 | planned     |
| J05 | in-progress |
| J06 | planned     |
| J07 | planned     |
| J08 | planned     |

## Android increment

Read-only ADB inventory with explicit emulator selection, boot probes, single APK metadata resolution, install -r and launch are wired into a separate command; no automatic device creation, Gradle build or foreground/stream proof. System image filtering and letterbox mapping passed unit tests in the foundation CI. The frozen lockfile is committed.

## Runtime safety increment

Reject occupied readiness ports independently of HTTP status, preserve external listeners, and wait for active operations before finalizing stop. Port inspection is advisory; it does not prove ownership after a bind race. Windows process-tree isolation remains blocked pending validation.

## Scanner and manifest draft

Detect package manager declarations and nearest workspace lockfiles, reject conflicting evidence, and expose a development manifest as an unsaved YAML document. The user must review commands and supply real readiness probes. No scripts are executed and no files are overwritten. Acceptance is pending CI and extension host validation.

## Android-first database management

See [database management](docs/database-management.md) for supported discovery evidence and planned native/Compose adapters. The first increment discovers engines and attaches external TCP endpoints without claiming authenticated readiness. No database is started, stopped or modified by this adapter. Engine-specific real fixtures remain pending.

## Brand and product positioning

Android-first positioning, vector mark, wordmark, theme variants, moodboard, design tokens, Activity Bar/Marketplace icon and bilingual README are versioned. Visual approval, actual screenshots, publisher availability, brand-use policy and publication remain pending.

## Execution approval integrity

The approved digest includes direct relative scripts and bounded ancestor build/package/lockfile evidence, including absence of known metadata. Manifest reads are bounded and confined. The extension revalidates before launch and restart; Smart Reload pauses after an approval mismatch. This is not an OS sandbox and cannot attest all transitive executable inputs or eliminate filesystem races. B08 and H04 remain in progress pending real host validation.

## Android foreground evidence

APK deployment now requires a matching resumed package reported by ADB after launch. Device identity is revalidated before launch and each foreground query; the selected ADB path is bound to the deployment. ADB errors no longer expose raw subprocess arguments. E07/E08 remain in progress pending real Android fixtures and Windows pilot evidence. Foreground verification is not Live View.

## Android toolchain discovery

SDK discovery checks bounded local.properties in Android and root layouts, absolute environment paths and conventional installations. JDK detection checks configured Gradle Java home and installed Java/Javac files without executing them. The new explicit List Installed AVDs command queries the emulator tool without creating or booting devices. E01 and E04 remain in progress; real SDK/JDK versions, AVD creation and boot evidence are pending.

## Explicit AVD boot

Boot an explicitly selected installed AVD on a reviewed even console port. Refuse existing device identities and occupied console/ADB port pairs; verify the serial, AVD name and boot readiness. This initial launch deliberately remains external: cancellation stops waiting and never kills an emulator. Port checks are advisory, real Windows boot and managed process-tree ownership are not yet verified, and AVD creation remains pending.

## Android APK catalog

Discover existing Gradle APK metadata in module and flavor output directories, ignore generated intermediates and dependencies, reject split or invalid output paths, and offer explicit app/variant selection before deployment. Metadata is bounded and rechecked after user approval. APK content attestation and Gradle build execution remain pending; no claim of real Android acceptance.

## Android application Logcat

Explicitly capture up to 200 recent log lines from main and crash buffers for a single running application PID on the selected emulator. Verify the device and PID before and after capture, redact output, bound time and memory, and never clear buffers. E08 remains in progress: live streaming logs, exited-process crash diagnosis and real-device acceptance are pending. PID reuse and arbitrary sensitive log text cannot be fully excluded.

## Gradle build runner

Review an explicit assemble task and selected Gradle project using the discovered JDK and project wrapper JAR. Bind approval to wrapper and bounded build metadata fingerprints; on POSIX, launch the wrapper main class without a shell, stream output, and request cancellation of the owned process group. No clean, install or automatic deployment is requested. Windows supports plan review only until process ownership and cancellation are verified. Wrapper hashes identify reviewed bytes but are not upstream authenticity proof; transitive build inputs, actual Gradle execution and incremental performance require pilot validation.

## Installed Android system images

Read-only inventory of standard Android SDK image folders, with bounded directory traversal, source.properties API/tag/ABI/revision checks, and nonempty system.img evidence. The command filters installed AOSP, Google APIs and Google Play images by a user-selected minimum API and ABI. No SDK package downloads, licenses, AVD creation or hardware compatibility claims. E03/E04 remain in progress pending real SDK fixtures and managed AVD creation.

## Pinned scrcpy video framing

Pin scrcpy 5.0.1, its upstream source commit, published server asset size and SHA-256. Reject nonmatching local server bytes. Implement a bounded H.264 stream framer with incremental codec/session/media headers, rotation generation, configuration and key-frame flags, exact 61-bit timestamps, and malformed/truncated input rejection. Tests use synthetic packets only. F02/F03 remain in progress: actual binary verification, authenticated local transport, socket lifecycle, decoder, input and measured physical streaming remain pending.

## Scoped ADB video transport

Prepare a randomized scrcpy video-only session with no clipboard, audio, power or control operations. Allocate an ADB forward using tcp:0 and no-rebind, verify the serial/port/socket tuple and remove only the confirmed mapping. A loopback reader checks the forward handshake and awaits its sink before consuming more framed events. F03 remains in progress: server staging/launch, complete authentication and physical host validation are pending. ADB forwarding is not cryptographic authentication, and ownership checks cannot eliminate external mutation races.

## Bounded scrcpy server session

Validate the selected server bytes locally and again on the selected emulator, stage them in a private temporary host directory and a session-specific device path, then start only the pinned video-only command with an explicit 120-second remote timeout. Retry initial socket connection within a bounded startup window, await the video sink and clean up only the scoped tunnel and verified remote file when the server exit is observed. Fail visibly when cleanup cannot be confirmed; no remote global termination. F02/F03 remain in progress: physical ADB/timeout behavior, real decoder and authenticated isolation are not verified.

## Experimental read-only Android Live View

The extension exposes an explicitly approved, local emulator preview using the exact pinned scrcpy server supplied by the user. H.264 Annex B packets are adapted to WebCodecs with SPS-derived codec identifiers, keyframe gating, bounded configuration and relative timestamps. A nonce-only CSP, strict acknowledgement messages, a bounded decoder queue and panel visibility cancellation limit the preview surface. F01 remains blocked and F04/H06 remain in progress pending real VS Code host tests, codec compatibility, visual evidence and security review. No input, clipboard or recording is enabled.

## Android navigation and gesture contract

A separate explicitly approved command sends Back, Home or Recent Apps through ADB to the selected emulator, with identity and workspace approval revalidation. A generation-bound single-pointer gesture tracker maps aspect-fit coordinates, cancels on rotation or leaving the display and serializes the pinned scrcpy touch packet. F05/F06 remain in progress: the gesture encoder is not connected to a live control socket; keyboard text, transport isolation and real device acceptance remain pending. Live View itself remains read-only.

## Editor-first Control Panel

The Activity Bar is a launcher, not the working surface. Selecting its view opens or reveals a singleton Control Panel in editor column one and closes the temporary primary sidebar, following Vinculivo/Noditrivo patterns. The central responsive dashboard groups existing workspace, Android and diagnostics commands and displays selected device, profile, reload and service state. Webview actions are allowlisted and existing approval checks are preserved. H01/H02/H06/H08 remain in progress: actual Extension Host click, focus, restored visibility and accessibility acceptance are pending.

## Detachable Control Panel

The central panel exposes a dedicated floating-window action using the native VS Code Move Editor into New Window command, only when the requesting panel is active. Existing panel reveal preserves its current placement; no independent runtime or second session is created. Native tab drag and context menu remain alternatives. H01/H08/I02 require real host verification of detach, reattach, multi-monitor focus and session continuity; no physical verification is claimed.

## Paired scrcpy control transport

An opt-in transport plan now supports the pinned server's video-then-control socket order. The control socket opens only after the video dummy byte, sends typed touch packets with serialized bounded writes, rejects unexpected inbound data and closes with the video session. The default stays video-only; no Webview input is wired in this increment. Loopback fixture tests verify socket ordering and packet bytes. F03/F05 remain in progress: actual emulator input and protection against hostile local processes remain unverified.

## Interactive Android Live View

Select read-only or explicitly approve interactive touch for the selected emulator. The Canvas sends bounded single-pointer messages only after rendering a frame; the host validates generation and coordinates, serializes the queue, revalidates selection/trust before writes and device identity before each down. Rotation, focus loss and pointer cancellation request gesture cancellation. Queue overflow or transport errors abort the session; remote cancellation on abrupt disconnect is best effort. F05/F06/H06 remain in progress: real emulator touch, keyboard input and local adversary isolation are not verified.

## Live View navigation and contribution standard

Interactive preview now exposes Back, Home, Recent Apps, Enter and Backspace as allowlisted paired scrcpy key events, serialized with touch input. Keyboard shortcuts apply only to the focused Canvas; arbitrary text and clipboard remain disabled. F06 remains in progress pending real Android input tests. All future pull requests must use the descriptive public contribution contract and template, including evidence, security impact and outstanding acceptance checks.

## Live View recovery and local metrics

Known transport endings offer an explicit new Live View session, after the old session returns and only with a fresh user selection and approval. Cleanup uncertainty, decoder incompatibility and integrity failures do not offer retry. The Canvas displays its local rendered frames per second; the host records payload bytes, media packets, acknowledged frames, host-to-Webview ACK duration and first ACK duration. These are local observations, not device-to-screen latency or verified benchmarks. F07/F08 remain in progress: external fallback, physical reconnection and measured pilot evidence are pending.

## Smart Reload coordination and Android incremental pipeline

Sensitive configuration changes pause reload even when excluded by user patterns. Generated directories are ignored, native HMR is delegated, and a bounded shared coordinator serializes managed service restarts. External services, database adapters and jobs are not auto-restarted. Android Smart Reload is a separate explicitly approved debug-module workflow bound to an existing APK variant, Gradle fingerprint and selected emulator. On POSIX, source changes trigger build then install -r and foreground verification; a failed build never reaches install. Stop, configuration changes and execution errors pause the watcher. Windows remains review-only until safe process-tree cancellation is established. G01–G06/G08 and H01/H08 remain in progress pending physical acceptance, measured reload evidence and broader module dependency handling.

## Windows native job supervisor

A Windows 10+ Job Object supervisor and isolated Node adapter are implemented. Process membership is atomic at creation; explicit handle inheritance, kill-on-close, parent-pipe cancellation and bounded job drain avoid image-name and stale-PID termination. A Windows integration fixture compiles the supervisor and checks descendants, independent processes, exit codes and argument quoting. C04/C06 remain in progress; production helper packaging, trusted provenance, Gradle integration, batch execution and real pilot acceptance remain gated.

## Windows Gradle integration

The Windows x64 development build now compiles the native supervisor from versioned source and embeds its SHA-256 in the extension bundle. Gradle and Android Smart Reload verify the fixed extension-installation helper before execution and use the owned Job Object runner without invoking a shell. Missing or altered helpers fail closed; unsupported architectures do not receive a helper. CI exercises the packaged helper and integrity rejection. C04, C06, E06 and G05 remain in progress: actual Gradle/Android pilot acceptance, generic Windows service lifecycle, batch execution and release provenance are pending.

## Windows managed services and jobs

Windows x64 sessions now use the verified packaged Job Object supervisor for reviewed native executables, including jobs and selective restart. The review digest and output include the canonical executable path, size and modification time; execution rechecks the reviewed identity. Only absolute drive-qualified EXEs or bare executable names resolved through absolute PATH entries are accepted, without implicit cwd or shell fallback. A Windows fixture exercises managed start, restart, stop and missing-helper rejection. C04/C06/D01 remain in progress: batch launchers, content attestation, port ownership races, physical pilots and release provenance are pending.

## Managed Android emulator boot

An explicit ownership selector offers the existing external AVD launch or a managed launch through the POSIX process group or verified Windows Job Object supervisor. Both paths reject active AVD identities and occupied console/ADB ports. Managed startup failures close only the owned process; a successful startup is not tied to a lifetime timeout. Stop Workspace and extension deactivation close the owned emulator after stopping its Live View and reload operations; no AVD wipe or deletion is requested. The Control Panel distinguishes managed and external selections. E04/C06/H02 remain in progress pending real emulator lifecycle validation, AVD creation and physical pilot evidence.

## Longer Live View sessions

Live View offers explicitly reviewed 2, 10 or 30 minute sessions, with a bounded remote timeout and local deadline. Socket closure receives a short normal-exit grace period before the owned ADB launcher is stopped. Read-only video also revalidates the approved workspace and selected device. F03/F07/H06 remain in progress pending physical streaming, external interactive fallback, long-session measurements and stronger local isolation.

## Android read-only snapshot recovery

A separately approved ADB screenshot is available from the Control Panel and after eligible Live View transport or decoder failures. It verifies the selected emulator before and after capture, bounds PNG size and dimensions, renders in a script-disabled local panel, and closes on workspace stop. Cleanup uncertainty and integrity failures never trigger the recovery offer. F04/F07/H06 remain in progress: this diagnostic fallback is not external interactive streaming or physical acceptance.

## Focused Android keyboard input

Interactive Live View accepts single printable ASCII characters using the pinned scrcpy INJECT_TEXT wire format and adds arrow navigation and forward delete. Keyboard and touch share the bounded queue, with device, trust and focus checks before input. Clipboard, paste, IME and modifier shortcuts remain disabled. Tab retains native Webview focus navigation. F06 remains in progress pending real emulator keyboard acceptance and broader character support.

## Explicit multi-module Android Smart Reload

Android Smart Reload can include up to 16 explicitly selected Gradle dependency module paths in addition to the target APK module. The reviewed plan binds canonical source paths and build metadata hashes; each build/deploy rechecks these values. Changes in the selected source trees trigger the same approved debug assemble and install pipeline. Unselected modules and generated outputs do not trigger redeploy; configuration changes pause it. G01/G03/G05/G06 remain in progress: automatic dependency graph discovery, Compose-specific behavior and physical pilot evidence are pending.

## Workspace database credentials

Manage Database Credentials saves, replaces and removes credentials for declared database services in VS Code Secret Storage. Keys are scoped by a hash of the canonical workspace root; each record is bound to the engine, loopback host and port shown at approval time and loading fails if the manifest endpoint changed. A non-secret index of service names allows removing entries that are no longer declared. H05 and DB05 remain in progress: no adapter consumes credentials yet, and diagnostics export, log redaction of stored values and Extension Host acceptance are pending.

## Authenticated PostgreSQL readiness

A PostgreSQL or PostGIS attachment with a stored credential becomes ready only after the pinned `pg` driver authenticates and runs a constant `SELECT 1`. Starting servers are retried within the service timeout; authentication, missing database and permission errors fail immediately with fixed codes. Without a credential, or for other engines, the attachment stays degraded and does not unblock dependents. The planner allows `healthy` dependencies only for engines with an authenticated check. CI runs the check against a disposable PostgreSQL 17.6 container. D03 and DB03 remain in progress: PostGIS image fixtures, managed lifecycle with data preservation, TLS and physical pilot evidence are pending, as are the other engines.

## Authenticated Redis and Valkey readiness

Redis and Valkey attachments with a stored credential become ready after `AUTH` and `PING` succeed over a bounded loopback connection. Only those two commands are sent; no keys are read or written. Loading servers are retried; authentication, permission and unexpected-protocol replies fail with fixed codes. CI runs disposable Redis 7.4.5 and Valkey 8.1.3 containers. DB03 and J05 remain in progress: TLS, servers without a password, database index selection, MySQL/MariaDB, MongoDB and SQL Server are pending.

## Authenticated MySQL and MariaDB readiness

MySQL and MariaDB attachments with a stored credential become ready after the pinned `mysql2` driver authenticates and runs `SELECT 1`. The driver's clear-text password plugin stays disabled, `LOCAL INFILE` and multiple statements are off, and access, permission and missing-database errors fail immediately with fixed codes. CI runs disposable MySQL 8.4.6 and MariaDB 11.8.3 containers. The three socket probes now share one bounded attempt helper. D04 and DB03 remain in progress: a data persistence fixture, managed lifecycle, TLS and pilot evidence are pending.

## Docker Compose lifecycle

The `docker-compose` adapter starts one declared service with `up --wait` in Compose's usual project, so existing volumes are reused. It refuses non-local engines and never builds, pulls, recreates or removes containers or volumes. Stop acts only on services that were not running before the start; already running services remain external. The Compose file and adjacent `.env` digest are part of the plan approval. CI verifies ownership, external-service preservation and volume data across stop and restart against a real engine. D02 remains in progress: included or extended files are not fingerprinted, and service discovery in the UI, health detail, logs, Windows pilot evidence and image acquisition with approval are pending.

## Compose manifest proposals

The manifest draft now proposes a `docker-compose` service for each database found in a Compose file and, when exactly one literal loopback-reachable TCP port is published for the engine's standard port, a `database` attachment that depends on it. Variables, ranges and ambiguous mappings produce no attachment. No dependency between application services and databases is invented. B05 and B07 stay at their previous states pending Extension Host acceptance.

## Authenticated MongoDB readiness

MongoDB attachments with a stored credential become ready after the pinned `mongodb` 6.x driver authenticates and runs `ping`. It connects directly to the approved endpoint and never follows replica set members elsewhere; credentials are not placed in a connection string. Authentication and permission errors fail immediately with fixed codes. CI runs a disposable MongoDB 8.0.13 container. The 6.x line keeps the Node version of the minimum supported VS Code. DB03 and J05 remain in progress: TLS, SQL Server, replica set discovery and read-only inspection are pending.

## Authenticated SQL Server readiness

SQL Server attachments with a stored credential use SQL authentication through the pinned `tedious` driver and run `SELECT 1` over an encrypted loopback connection. Login, missing database and permission error numbers fail immediately. Unit tests cover error mapping, retry and cancellation only: **the check has not been run against a real SQL Server**, because the container requires accepting Microsoft's licence terms (PENDING_OWNER_VALIDATION, opt-in fixture). DB03 remains in progress.

## Diagnostics export and redaction

Export Diagnostics opens an unsaved JSON report built from an allowlist of fields: versions, platform, trust, Android toolchain presence, service states and the last 200 log lines each, and the names of stored credentials. Stored passwords are removed by exact value, and pattern redaction now also covers quoted JSON keys, connection-string passwords, any URL user information, Basic and Bearer headers, common access key formats and multi-line private keys. Nothing is written to disk or sent. H05 is implemented pending Extension Host acceptance; D08 remains in progress.

## Crash restart policy

A managed command service can declare `restart: { maxRetries, backoffMs }`. After an unexpected exit of a ready process it is restarted with exponential backoff capped at one minute, rechecking plan approval each time; a run of at least one minute restores the retries and a manual restart resets them. Stop cancels a pending retry. Without the block behavior is unchanged. C08 is implemented; the process-level test runs on Linux CI, and Windows pilot evidence is pending.

## Command readiness checks

Managed services can use `health: { type: command, exec: { file, args } }`, alone or inside `all`. The command runs without a shell in the service folder with a five second limit per attempt; only its exit status is used and its output is discarded. Attached services cannot declare one. Plan approval covers the command, referenced scripts and, on Windows, the executable identity. C05 is implemented.

## Parallel dependency scheduler

Workspace start now runs independent services concurrently, at most four at a time, and starts each one only after its dependencies settle; a failed dependency still blocks its dependents while unrelated services continue. Compose starts remain serialized because ownership is derived from the running service set. Stop keeps the reverse dependency order. C02 is implemented.

## Go build-then-swap

A `go` service may declare `go: { package, args }` instead of `exec`. Vivativo builds to a new temporary binary and replaces the running process only after a successful build; a failed rebuild leaves the previous binary serving, marks the service `degraded` and keeps Smart Reload watching. Windows approval binds the `go` executable identity. D06 is implemented; a real Go test runs on Linux CI and passed locally on Windows through the supervisor; pilot evidence is pending. G06 remains in progress for Android.

## Explicit migration jobs

A job marked `migration: true` requires its own modal confirmation at every start, showing the command, folder and the databases declared in its dependency chain, and rechecking plan approval afterwards. Declining it, or running without a confirmation handler, fails the job and blocks its dependents. D07 is implemented pending Extension Host and pilot acceptance.

## Extension Host tests

`pnpm test:extension` launches the minimum supported VS Code (1.99.0) twice, trusted and in Restricted Mode, and checks activation, registration of every contributed command and panel action, that the Control Panel tab opens, the diagnostics report, the manifest draft and that Start executes nothing without trust. It also records that a Webview on that version reports H.264 (`avc1.42E01E`) support through WebCodecs. This is capability evidence for F01, not video playback: F01 stays blocked. The Control Panel content, dialogs and multi-root behavior are not automated. CI runs it on Linux and Windows.

## VSIX packaging

`pnpm package:vsix` builds a VSIX, collects the license texts of bundled production dependencies and fails if required files are missing or sources, tests, source maps or environment files would be included. `pnpm test:vsix` installs and uninstalls it in a clean VS Code 1.99.0. CI does both on Windows, so the package carries the Job Object supervisor, and keeps it as a 14 day artifact for manual acceptance. I07 is verified for installation; behavior of the installed package is part of owner acceptance. Nothing is published; I08 remains planned and requires authorization.

## Gradle module suggestions

Android Smart Reload now prefills the additional modules by following `project(...)` dependencies from the application module's Groovy or Kotlin build scripts, ignoring comments and test-only configurations. It is static analysis without running Gradle: type-safe `projects.*` accessors, relocated `projectDir` modules, version catalogs and logic in convention plugins are not resolved. The user still reviews the list and the approval binds it. G01/G03/G05 remain in progress.

## Safe AVD creation

Create AVD lists installed system images and the AVD manager device profiles, and creates the device by running the command-line tools main class with the discovered JDK, without a shell. It refuses names already used by any AVD file, never passes `--force`, never downloads packages or answers licence prompts, and confirms the result through the emulator inventory. Cancellation stops the tool but removes no files. Images for minor SDK releases such as `android-37.0`, previously ignored, are now detected. Verified once on Windows against a real SDK with a temporary `ANDROID_AVD_HOME`; Extension Host and boot acceptance of a created device are pending. E03/E04 remain in progress.

## Screenshots saved on the emulator

Owner-requested addition to the plan. Save Screenshot on Emulator captures the selected emulator into `Pictures/Vivativo` with a timestamped name, refuses to replace an existing file, reads the saved PNG back to validate it and asks the media library to list it. Verified once against a real headless API 35 emulator on Windows: the file was saved and appeared in the media library. The command and its dialog still need Extension Host acceptance by the owner. F04 remains in progress.

## Real emulator acceptance

`pnpm test:android` is an opt-in suite that creates a throwaway AVD, boots it headless, and checks screenshot saving, Home key, touch and text control, rotation, a live 30 second Live View inside VS Code 1.99.0 and cleanup. It passed on Windows with an API 35 image; details are in ADR-005. F01 and F02 are verified; F04, F05 and E04 are implemented, with owner acceptance of the dialogs and manual use pending. CI does not run it because it needs an emulator and the separately obtained scrcpy server.

## Wheel scrolling and accented typing

Interactive Live View sends the mouse wheel as bounded scrcpy scroll events and types the accented letters the pinned server can compose, including `ñ`. Characters it cannot compose, such as `ç`, `¿` and `¡`, are not sent. AltGr combinations are no longer discarded, so layouts that need AltGr for `@` can type it. The emulator suite verifies accented text and wheel scrolling on API 35; the keyboard handling inside the Webview, including dead keys and AltGr, needs manual acceptance. F05 is implemented; F06 is implemented with that limitation.

## Error catalog

Every thrown error code belongs to one catalog with a category, an explanation and a next step in English, Spanish and Brazilian Portuguese; a test fails when a new code is missing from it. Command failures show the localized explanation, the action and the code, and write the redacted detail to the output channel. Catalog texts contain no runtime values. A05 is implemented.

## Website

Owner-requested addition to the plan. `site/` generates a static website into `landing/` for vivativo.armotusitio.com.ar: presentation, privacy, terms, cookies, legal notice, MIT license, security, support and a 404 page, with an Apache `.htaccess`. It uses no cookies, analytics, forms or third-party resources. Checked in a local browser at desktop and phone widths in light and dark; the Apache rules are not verified on the hosting. The owner confirmed MIT as the license. Legal texts have not been reviewed by a lawyer, and the owner publishes the site.

## Installation diagnostics and real deployment

Package manager rejections (signature, downgrade, storage, ABI, SDK level, unsigned) map to their own error codes, and a crash at launch is detected in the crash buffer after the launch time, printing the redacted stack trace. `pnpm test:android` builds a small application with only the SDK build tools and the JDK and verifies install, launch, foreground, log capture, two rejections and a crash on a real emulator. E07 is verified; E05 is implemented, with Gradle-produced packages still pending owner pilots. E08 stays in progress.

## Android Doctor and live log

Doctor reports SDK, emulator tool, command-line tools, JDK, system images, virtual devices, connected devices and hardware acceleration, each failed check with its catalog explanation; SDK tools run only in a trusted workspace. The live application log follows one process into its own output channel, redacted and rate limited, and ends when the process exits, on Stop Workspace or after 30 minutes. Verified on a real emulator on Windows. E01, E02, E03 and E08 are implemented; E06 is marked implemented on existing code, but a real Gradle build is still unverified and is part of the owner pilots.

## Node launchers on Windows and the Node/Next.js adapter

On Windows `npm`, `npx`, `pnpm`, `yarn` and other npm-generated `.cmd` launchers are started as `node.exe` plus the script they point to, without `cmd.exe`. The launcher is only read; both the Node executable and the script are shown and bound by plan approval. Other batch files remain unsupported by design, because passing arguments through `cmd.exe` allows command injection. Integration tests start the proposed `npm` and `pnpm` development scripts in a folder with spaces and verify that Stop ends the whole process tree, on Windows and Linux. Next.js services accept only native reload or manual review. C04 and D05 are implemented.

## Unified service logs

Process output is split into redacted lines carrying a time, a session-wide sequence number, the service and its launch attempt. Each service keeps its own bounded history, so a noisy one cannot evict another. Open Service Logs shows one service or all of them in order. A user-level setting, off by default and not overridable by a workspace, also writes them to rotating files in the VS Code log folder. D08 is implemented.

## Per service reload control and stale Android state

Smart Reload can pause one service; its changes are held and applied once on resume. The Control Panel and the picker show whether each watched service is paused, its last and average reload time and failures. When an Android rebuild fails, nothing is installed, the panel says the emulator still runs the previous version and watching continues; other failures still pause it. G01, G03–G06 and G08 are implemented on code and unit evidence; measured reload on a real Gradle project remains part of the owner pilots.

## Embedded web preview

Open Web Preview offers a preview inside VS Code or the browser for the loopback URLs of the approved plan. The page is inspected first: framing restrictions, redirects to another origin or no response lead to the browser instead. The Webview policy allows only that origin and accepts a single fixed message. The Extension Host test verifies that a loopback application runs inside the preview on VS Code 1.99.0 on Linux and Windows. G07 is implemented.

## External viewer fallback and stream cost

An explicitly approved external viewer runs a scrcpy client that the developer installed and selected, without clipboard sync, as an owned process closed by the same command or Stop Workspace; it is also offered after Live View failures. The stream report adds payload bitrate and the CPU and memory of the extension host. F07 and F08 are implemented. A real scrcpy desktop client has not been run (PENDING_OWNER_VALIDATION), and device-to-screen latency is not measured.

## Live View transport isolation

The stream no longer uses `adb forward`: both connections go through the local ADB server to the session's socket, so Live View adds no listening port. Custom or remote ADB servers are refused. Framing, backpressure and cleanup are unchanged. F03 is implemented; authentication relies on the ADB server trust boundary, as recorded in ADR-005.

## Editor schema, decision records and ownership evidence

A JSON Schema generated from the runtime manifest schema validates `vivativo.json` in VS Code, and `vivativo.yaml` with a YAML extension; a test keeps it current, and valid and invalid fixtures are checked by both the runtime and the examples in the documentation. Cross-service rules are enforced by the extension, not by the editor schema. ADR-001, ADR-002 and ADR-006 describe the current design and ADR-004 records the security model. C06 and C07 are verified by integration tests on Windows and Linux that keep unrelated processes, external listeners and external Compose services alive, and report occupied ports without stopping them. A04, C06 and C07 are verified; A06 and B08 are implemented.

## Android module detection and multi-root identity

The scanner reports Android application modules from Gradle scripts with their literal application ID and candidate variants from build types and one flavor dimension, as medium confidence evidence; Gradle is not run. Build and Android Smart Reload offer those assemble tasks and accept a typed one. In multi-root windows Scan Workspace covers every folder, each with a stable identity and a unique label, and the panel names services with their folder. One workspace session runs at a time. B04 and B06 are implemented; Extension Host coverage of a multi-root window and real project evidence remain pending.

## Compose completion and database persistence evidence

Plan approval now covers files reached through `include`, `extends` and `env_file`, inside the workspace; remote or interpolated references are refused. A failed start reports container state and exit code, container output joins the unified log, and a missing image leads to Download Compose Image, which lists the image names and downloads only after approval. CI runs real Compose PostgreSQL and MySQL: a dependent job waits for authenticated readiness and data survives stop and start. An integration test proves a launcher runs exactly once with several dependents. D01, D03 and D04 are verified; D02 is implemented, with Windows pilot evidence pending.

## Localization coverage and Restricted Mode

Tests now require every runtime message and manifest contribution in Spanish and Brazilian Portuguese with matching placeholders, and reject literal text in dialogs and pickers. They found nine untranslated messages and the main start, device and deployment dialogs written only in English; all are translated. The Extension Host test runs every action that needs trust in Restricted Mode and requires each to refuse at once without running anything, on Windows and Linux. H04 is verified; H08 is implemented, with contrast and screen reader review pending.

## Dashboard, device view and light profiles

The Control Panel shows each service's state in the reader's language with its dependencies and the explanation of a failure; the emulators from the last query with serial, state, selection and ownership; separately, which screen views and log streams are active; and free memory and CPU load, refreshed while visible. Under load the status bar is tinted, without notifications, and the light emulator and video profiles are offered first. The light video limit is verified on a real emulator. A browser check of the panel page found keyboard operation, visible focus, 4.5:1 text contrast with a dark theme, no overflow at 390 px and untrusted text rendered as text. H01, H02 and H07 are implemented, with owner acceptance and screen reader review pending.

## Live View cleanup confirmation

The emulator suite once found a server file left behind, intermittently, after closing a stream during a rotation. When a normal exit is not observed, the session now confirms on the device that no process carries its random identifier before verifying and removing its own file; otherwise it still reports unconfirmed cleanup. The failure was not reproduced again in isolation, so the exact trigger is not established.

## Read-only database inspection

Inspect Database Structure lists table or collection names, or Redis key counts, with a stored credential after approval, in a read-only transaction where the engine has one, and reads the schema table of a chosen SQLite file through a read-only handle. Records, column values and key names are never read; lists are limited to 200 names. CI verifies it against real PostgreSQL, MySQL, MariaDB, MongoDB, Redis and Valkey with marked data, and SQLite with a real file; SQL Server is unverified. Database items: DB01–DB03 and DB05 implemented with that SQL Server gap; DB04 is covered by the Compose persistence evidence; DB06 has unit evidence for several databases on custom ports and per workspace credential scope.

## Release audit, benchmarks and Webview security

`pnpm audit:release` fails on a bundled licence outside a permissive allowlist and writes a CycloneDX inventory, which is also packaged in the VSIX and kept by CI. `pnpm benchmark` enforces budgets for bundle size, manifest planning, workspace scanning, log processing and video framing, and the Extension Host test bounds activation time. A production advisory in `minimatch` was fixed by updating to 11.0.8, and a later one by 11.0.10. The threat model is in `docs/security/threat-model.md`. One test checks every Webview policy and feeds malformed and privileged messages to every parser. H06 is verified; I06 is implemented, and the independent security and legal licence reviews remain release gates.

## Release 0.1.0

The owner uploaded the 0.1.0 preview to both stores on 2026-11-29. The same day 0.1.1, without the preview label, was published to both stores through the workflow with a GitHub release. Its automatic run failed on the Windows line endings and a manual run completed it after the fix, so a merge-to-store run without intervention is still unproven. The website announces both stores. The items below are the ones still open and are listed as limitations or owner tasks.

## MCP tools for AI agents

A read-only MCP server (`dist/mcp.mjs`, built with `@armotusitio/mcp-kit`) offers `vivativo_check_android_setup` (the Android doctor) and `vivativo_list_devices` (ADB inventory and installed AVDs) to Lola in the ArmotuSitio IDE and to other MCP clients. Both were called over real stdio against the Rumbelia project on the owner's computer. Starting emulators, installing APKs and reading Logcat through MCP are planned and will ask the user before any effect.

## Release blockers

- I03–I05: the project pilots on the owner's computer.
- I08: publisher name, brand availability, an independent security review, a legal licence review and explicit publication authorization.
- Unverified: SQL Server on a real server (needs acceptance of Microsoft's licence), a real external scrcpy client, real Gradle project builds, manual use of dialogs and pickers, light and high contrast themes with a screen reader, and macOS.
