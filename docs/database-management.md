# Database management

Android development is the product's primary workflow. Vivativo must also orchestrate the infrastructure that an Android application needs, including multiple databases in the same workspace.

| Engine               | Discovery evidence         | Initial adapter         |
| -------------------- | -------------------------- | ----------------------- |
| PostgreSQL / PostGIS | Compose image, Node driver | External TCP attachment |
| MySQL / MariaDB      | Compose image, Node driver | External TCP attachment |
| MongoDB              | Compose image, Node driver | External TCP attachment |
| Redis / Valkey       | Compose image, Node driver | External TCP attachment |
| SQL Server           | Compose image, Node driver | External TCP attachment |
| SQLite               | File signature, dependency | Discovery only          |

A dependency is not proof of a running server. TCP connectivity is not authentication or proof of database health. An attached database is external and cannot be stopped by Vivativo. A TCP-only attachment is displayed as degraded, and cannot satisfy a healthy dependency.

Example configuration (add to the selected profile's services):

```yaml
services:
  db:
    adapter: database
    databaseEngine: postgresql
    mode: attach
    health:
      type: tcp
      host: 127.0.0.1
      port: 5432
```

## Credentials

Run **Vivativo: Manage Database Credentials** in a trusted workspace after declaring the database service in the manifest. The user name may be empty for engines that authenticate with a password only, and the database name is optional.

- The manifest never contains credentials; the service name is the reference.
- A stored credential is bound to the engine, host and port shown when it was saved. After changing any of them, save the credential again.
- **Remove one credential** and **Remove all workspace credentials** also work for services that are no longer declared.

Stored credentials are not used for readiness checks yet. A TCP attachment remains degraded.

## Follow-up acceptance

- Engine-specific authenticated readiness, using SecretStorage references and disposable integration fixtures.
- Native and Docker Compose lifecycle, per-project ownership and persistent volumes.
- Explicit migration jobs with dependency gating and sanitized failures.
- SQLite read-only metadata inspection, without copying user data.
- Read-only schema inspection for SQL and NoSQL engines; no arbitrary write queries in the initial scope.
- Support non-default ports, multiple engines, independent database versions and isolated tenants.
- Never infer credentials from logs or expose environment contents. No automatic database installation, destructive reset, volume removal or schema changes.

PostgreSQL and MySQL/MariaDB retain P0 status under D03/D04. Additional engines extend the existing J05 scope; discovery can advance before full adapters. All actual engine readiness and preservation tests remain pending.
