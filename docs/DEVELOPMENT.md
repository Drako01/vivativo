# Development

Contributions follow [CONTRIBUTING](../CONTRIBUTING.md) and [AGENTS](../AGENTS.md); publishing follows the [release guide](RELEASE.md) (in Spanish).

## Set up

Node.js 22+ and pnpm 10.11.0:

```bash
git clone https://github.com/Drako01/vivativo.git
cd vivativo
pnpm install --frozen-lockfile
pnpm verify:pr
```

Open the repository in VS Code and press F5. Each pull request run also attaches a **vivativo-vsix** artifact to the Windows integration job, which can be installed with `code --install-extension <file>.vsix`.

## Layout

The TypeScript monorepo separates contracts, scanning, orchestration, runtime adapters, Android tooling, the device bridge and the VS Code extension; the core does not import VS Code APIs. Decisions are recorded in [architecture](architecture). The sources of the website, including the privacy and legal pages, are in [site](../site/README.md).

Editable brand assets are in [assets/brand](../assets/brand) with their [guide](brand/README.md); concept art is not a screenshot of the application. The screenshots in [assets/screenshots](../assets/screenshots) are real captures of the extension in VS Code 1.99.0 with a sample project and a temporary emulator; some were only cropped. Take them again when the interface changes, from a folder whose path carries no personal data.

## Checks

[ROADMAP](../ROADMAP.md) records each deliverable of the [acceptance criteria](ACCEPTANCE.md) with its evidence.

| Check                                    | What it covers                                                                              | Where it runs         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------- |
| `pnpm verify:fast`                       | Formatting, lint, types and unit tests                                                      | CI                    |
| `pnpm test:integration`                  | Real processes, ownership, Go, `npm` and `pnpm` scripts                                     | CI, Windows and Linux |
| `pnpm test:databases`                    | Six real database engines and Compose with persistent data                                  | CI, Linux             |
| `pnpm test:extension`                    | Activation, commands, result pages, language, web preview and Restricted Mode in VS Code    | CI, Windows and Linux |
| `pnpm package:vsix` and `pnpm test:vsix` | Package contents and clean install                                                          | CI, Windows           |
| `pnpm test:android`                      | Emulator creation, deployment, crash detection, logs, input, rotation, live screen, cleanup | Manual, Windows       |
| `pnpm audit:release`, `pnpm benchmark`   | Bundled licences, component inventory and performance budgets                               | CI, Linux             |

Not covered by these checks: SQL Server against a real server, a real external scrcpy client, builds of real Gradle projects, dialogs and pickers by hand, macOS, and the [project pilots](pilots/README.md).
