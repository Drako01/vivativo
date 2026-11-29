# Threat model

Scope: Vivativo 1.0 on a developer's own computer. The design decisions are in [ADR-004](../architecture/ADR-004.md) and the limits of each feature in [SECURITY.md](../../SECURITY.md). This document is the project's own analysis; it is not an independent security review, which remains a release gate.

## Trust boundaries

| Boundary                     | Trusted side               | Untrusted side                              |
| ---------------------------- | -------------------------- | ------------------------------------------- |
| Workspace contents           | Extension code             | Manifest, scripts, Compose and Gradle files |
| Process and container output | Extension code             | Everything services print                   |
| Webviews                     | Extension Host             | Page messages and framed applications       |
| Local network                | Approved loopback endpoint | Any other local listener or server reply    |
| Emulator                     | ADB server                 | Applications and data on the device         |
| Dependencies                 | Reviewed, locked versions  | Future releases                             |

## Threats and controls

| Threat                                             | Control                                                                                   | Remaining risk                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Opening a hostile folder runs code                 | Restricted Mode refuses every effect; tested for each action in VS Code                   | A trusted folder runs what the developer approves                  |
| Files change between review and execution          | Digest of manifest, scripts, build and Compose inputs and executables, rechecked per step | Transitive inputs and same-user races are not covered              |
| Command injection through configuration            | Argument arrays, no shell; Windows launchers run through `node.exe`                       | Package scripts run in a shell as the project defines              |
| Stopping or destroying what is not ours            | Ownership per session, Job Objects and process groups; no volume or AVD deletion          | Compose ownership can miss a concurrent external start             |
| Stolen database credentials                        | SecretStorage, endpoint binding, approval lists recipients, loopback only                 | A hostile local listener on the approved port can receive them     |
| Hostile database replies                           | Size and time limits, fixed error codes, unsafe protocol features disabled                | Driver vulnerabilities                                             |
| Secrets in logs and reports                        | Redaction before display, export and files; export is unsaved and allowlisted             | Unknown secret formats                                             |
| Webview script injection or privileged messages    | Content Security Policy, no local resources, exact message shapes; tested                 | Flaws in the editor's Webview isolation                            |
| Framed application attacking the preview           | Sandboxed frame of one loopback origin; one fixed message                                 | The application can do what its own origin allows                  |
| Another local program reaching the emulator stream | No forwarded port; access requires the ADB server                                         | Any local program with ADB access controls the emulator            |
| Tampered scrcpy server or Windows helper           | Pinned size and SHA-256, verified on host and device                                      | Pins are not signatures; a replaced extension defeats them         |
| Vulnerable or unsuitably licensed dependency       | Locked versions, licence allowlist, component inventory, advisory review                  | Advisories published after a release                               |
| Denial of service by large inputs                  | Budgets on scanning, files, logs, video packets and lists                                 | A hostile project can still consume resources through its own code |

## Before a release

1. Independent review of the execution approval, process ownership, credential handling and Live View transport.
2. `pnpm audit:release` and `pnpm audit --prod` reviewed for the exact commit.
3. The physical pilots, recorded with the version tested.
