# Database management

Android development is the product's primary workflow. Vivativo must also orchestrate the infrastructure that an Android application needs, including multiple databases in the same workspace.

| Engine               | Discovery evidence         | Initial adapter                              |
| -------------------- | -------------------------- | -------------------------------------------- |
| PostgreSQL / PostGIS | Compose image, Node driver | External attachment, authenticated readiness |
| MySQL / MariaDB      | Compose image, Node driver | External attachment, authenticated readiness |
| MongoDB              | Compose image, Node driver | External TCP attachment                      |
| Redis / Valkey       | Compose image, Node driver | External attachment, authenticated readiness |
| SQL Server           | Compose image, Node driver | External TCP attachment                      |
| SQLite               | File signature, dependency | Discovery only                               |

A dependency is not proof of a running server. TCP connectivity is not authentication or proof of database health. An attached database is external and cannot be stopped by Vivativo. An attachment that has not passed an authenticated check is displayed as degraded, and cannot satisfy a healthy dependency.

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

## Authenticated readiness

Available for `postgresql` (including PostGIS servers), `mysql`, `mariadb`, `redis` and `valkey`. When the workspace starts, Vivativo waits for the TCP probe and then authenticates with the stored credential. PostgreSQL, MySQL and MariaDB then run `SELECT 1`; Redis and Valkey receive only `AUTH` and `PING`. The approval dialog lists which services and endpoints will receive a stored credential.

| Result                                                                                                             | Service state                              |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Query succeeds                                                                                                     | `ready`; healthy dependents start          |
| No stored credential, or engine without a check                                                                    | `degraded`; dependents do not start        |
| `database-authentication-failed`, `database-not-found`, `database-permission-denied`, `database-username-required` | `failed` immediately                       |
| Server not accepting queries before `timeoutMs`                                                                    | `failed` with `database-readiness-timeout` |

The TCP probe and the authenticated check each use up to the service `timeoutMs`. The user name is required for PostgreSQL, MySQL and MariaDB. For PostgreSQL the database name defaults to the user name; for MySQL and MariaDB no database is selected when it is empty. `database-authentication-method-rejected` means the server asked for the password in clear text, which Vivativo refuses for MySQL and MariaDB. For Redis and Valkey leave the user name empty to use password-only `AUTH`; the database name is ignored, and a server without a password cannot be verified. `database-protocol-unexpected` means the port did not answer like Redis. Connections are loopback only and do not use TLS. Readiness is checked at start and is not continuously monitored.

Maintainers can run the real-server test with Docker using `pnpm test:databases`. For each engine it publishes a throwaway container on a random loopback port and removes only that container.

## Follow-up acceptance

- Authenticated readiness and disposable integration fixtures for the remaining engines, plus a PostGIS image fixture.
- Native and Docker Compose lifecycle, per-project ownership and persistent volumes.
- Explicit migration jobs with dependency gating and sanitized failures.
- SQLite read-only metadata inspection, without copying user data.
- Read-only schema inspection for SQL and NoSQL engines; no arbitrary write queries in the initial scope.
- Support non-default ports, multiple engines, independent database versions and isolated tenants.
- Never infer credentials from logs or expose environment contents. No automatic database installation, destructive reset, volume removal or schema changes.

PostgreSQL and MySQL/MariaDB retain P0 status under D03/D04. Additional engines extend the existing J05 scope; discovery can advance before full adapters. All actual engine readiness and preservation tests remain pending.
