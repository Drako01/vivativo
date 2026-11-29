# Contributing

Use feature branches and PRs. Run pnpm format, lint, typecheck, test, integration and build before review. Record acceptance evidence and update ROADMAP. Do not publish a stable release without all release gates.

## Pull request descriptions

Use the [pull request template](.github/pull_request_template.md). Write for external contributors who have not followed earlier development. Explain why the change exists, how it works, how to validate it and what remains out of scope. Prefer English for public PR bodies. Link evidence and roadmap identifiers; distinguish passing CI from manual acceptance. Do not include secrets, private logs or unverified claims. Preserve required checks and enable AutoMerge for maintainer delivery.

Run `pnpm test:extension` for changes to commands, activation or Webviews. It downloads the minimum supported VS Code into `.vscode-test/` and opens it with a temporary profile.
