# Security

Use private vulnerability reporting via repository security settings if available; otherwise contact the maintainer privately. Do not include secrets, device screenshots or personal data in public issues. Local-first. No telemetry. The initial implementation accepts only loopback HTTP/TCP probes and does not automatically execute detected scripts. Redaction is best effort, not a guarantee. Windows process-tree control, full script fingerprinting, secret storage, bridge authorization and security review are release blockers.

The experimental Windows supervisor uses atomic Job Object membership and a restricted inherited handle list. Its adapter requires a trusted absolute helper path; no workspace binary discovery or shell fallback is permitted. Packaging provenance and production integration remain release gates.

The Windows x64 build binds the native helper SHA-256 to the bundled extension. Gradle and Android Smart Reload resolve only the fixed installation-relative helper and verify it before each invocation. This is an integrity check within a trusted installation, not code signing, a sandbox, or protection against a malicious replacement of the entire extension or same-user filesystem races. Generic managed Windows services and batch execution remain gated.

Managed Windows services and jobs now require the verified helper and an executable identity bound to the plan. The resolution excludes implicit working-directory search and batch launchers. Canonical path, size and modification time are not cryptographic executable attestation and do not eliminate filesystem races.

Managed emulator launch requires explicit ownership approval, an installed AVD identity, free console/ADB ports and the verified Windows helper where applicable. Stop acts on the owned process, not a discovered PID, and never requests AVD wipe or deletion. Port and ADB identity checks remain advisory against external races; real emulator shutdown and persistence acceptance are pending.

Longer Live View sessions remain explicitly bounded; the remote timeout includes a 30-second safety margin. Cleanup uncertainty prevents automatic recovery. Both read-only and interactive streams revalidate the selected device and workspace before delivering events.

Snapshot recovery requires separate approval and verifies the selected device before and after capture. PNG size and dimensions are bounded; the local Webview disables scripts and no recording is written to disk. Structural checks do not constitute a complete PNG decoder validation. Integrity and uncertain-cleanup errors do not offer recovery.

Focused text injection accepts only one printable ASCII character per event, through the bounded serialized control queue with trust, device and active-panel checks. No clipboard access, logging of typed characters, paste, IME or arbitrary commands are introduced.

Additional Android reload modules require explicit approval, bounded relative paths inside the selected Gradle project, canonical source directories and build metadata fingerprints. Alias paths are rejected. These checks do not attest arbitrary Gradle plugins or all transitive dependencies.

Database credentials are entered only through VS Code input boxes and stored in Secret Storage, never in the manifest, Webviews, output channel or workspace state. Entries are scoped to the canonical workspace path and bound to engine, loopback host and port; a changed endpoint fails closed instead of reusing the password. Workspace state keeps service names only. Secret Storage protection depends on VS Code and the operating system keychain. Moving or renaming the workspace folder leaves earlier entries under the previous scope, so remove them before moving it.

Authenticated PostgreSQL readiness sends a stored credential only after plan approval, to the bound loopback endpoint, and rechecks the approval first. Server messages and driver errors are replaced with fixed codes. The connection does not use TLS and the server chooses the authentication method: a hostile local process listening on the approved port could request the password in clear text. Verify which process owns the port, and prefer a dedicated least-privilege development role. The `PG*` environment variables do not supply the host, port, user, password or database.

Redis and Valkey readiness uses the same approval, binding and fixed-code rules. `AUTH` carries the password in clear text by protocol design and the connection does not use TLS, so only use it with a trusted local process. Commands are length-prefixed and replies are limited to 4 KiB.

MySQL and MariaDB readiness refuses the clear-text password plugin, disables `LOCAL INFILE` so a server cannot request local files, and allows a single statement per query. The connection does not use TLS; with the SHA-2 authentication plugins the server supplies the key that protects the password, so this does not authenticate a hostile local server.

Approving a plan with Docker Compose services is equivalent to approving code execution: a Compose file can mount host paths or request privileged containers. Vivativo refuses non-local Docker engines, never builds, pulls, recreates or removes containers or volumes, and stops only services it started. The approval covers the Compose file, the files it reaches through `include`, `extends` and `env_file`, and their `.env` files, but not images, build contexts or other mounted content. Remote and interpolated references are refused. An image is downloaded only through Download Compose Image after the names are approved. Ownership is derived from which services were running before and after the start, which cannot exclude a concurrent external start.

MongoDB readiness connects directly to the approved loopback endpoint without TLS and sends only `ping` after authentication. The connection string never contains credentials. The driver's SCRAM exchange does not send the password in clear text.

SQL Server readiness encrypts the loopback connection but accepts any certificate, so it does not authenticate the server. Only SQL authentication is used; no cloud or Windows identity is requested.

Export Diagnostics produces a local unsaved document from allowlisted fields and removes stored database passwords by exact value (values shorter than four characters are left to pattern redaction). Pattern redaction cannot recognize every secret: review the report before sharing it. The report excludes the manifest, environment values and workspace paths as fields, but application logs may contain paths or personal data.

Command readiness checks execute repeatedly as part of the approved plan, without a shell, only for managed services. On timeout only the direct process is killed; use checks that do not leave child processes.

A `go` service compiles and runs workspace code, including build-time tools invoked by the Go toolchain; approving it is approving code execution. Source files are intentionally not part of the plan digest, as with any development server. Binaries are written to a temporary folder removed on Stop.

Migration jobs need a separate confirmation per run. The listed databases come from declared dependencies only; Vivativo cannot verify which database the command actually changes and provides no backup or rollback.

On Windows, a recognized Node launcher is read to find its script, which runs through `node.exe` without `cmd.exe`. Package manager scripts themselves are executed by the package manager through a shell, as part of the approved project. The `npm` entry point used is the one installed beside the launcher, not one chosen by a global prefix.

File logging is off by default and only a user setting enables it. Files hold redacted service output in the VS Code log folder; redaction is best effort.

The external viewer is a program the developer selects; Vivativo only checks its file name, shows its path for approval and passes the emulator serial. It is not verified or sandboxed.

Live View opens no forwarded port: it reaches the emulator through the local ADB server, which already grants any local process control of the device. Custom or remote ADB servers are refused.

Inspection returns names only, but names can themselves be sensitive; they open in an unsaved document. The connections have the same limits as readiness checks. Use a user with the least catalog access you need.
