# Database management

Android development is the product's primary workflow. Vivativo must also orchestrate the infrastructure that an Android application needs, including multiple databases in the same workspace.

| Engine               | Discovery evidence         | Initial adapter                                                                  |
| -------------------- | -------------------------- | -------------------------------------------------------------------------------- |
| PostgreSQL / PostGIS | Compose image, Node driver | External attachment, authenticated readiness                                     |
| MySQL / MariaDB      | Compose image, Node driver | External attachment, authenticated readiness                                     |
| MongoDB              | Compose image, Node driver | External attachment, authenticated readiness                                     |
| Redis / Valkey       | Compose image, Node driver | External attachment, authenticated readiness                                     |
| SQL Server           | Compose image, Node driver | External attachment, authenticated readiness (not yet verified on a real server) |
| SQLite               | File signature, dependency | Discovery only                                                                   |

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

Available for `postgresql` (including PostGIS servers), `mysql`, `mariadb`, `mongodb`, `redis`, `valkey` and `sqlserver`. When the workspace starts, Vivativo waits for the TCP probe and then authenticates with the stored credential. PostgreSQL, MySQL and MariaDB then run `SELECT 1`; Redis and Valkey receive only `AUTH` and `PING`. The approval dialog lists which services and endpoints will receive a stored credential.

| Result                                                                                                             | Service state                              |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Query succeeds                                                                                                     | `ready`; healthy dependents start          |
| No stored credential, or engine without a check                                                                    | `degraded`; dependents do not start        |
| `database-authentication-failed`, `database-not-found`, `database-permission-denied`, `database-username-required` | `failed` immediately                       |
| Server not accepting queries before `timeoutMs`                                                                    | `failed` with `database-readiness-timeout` |

The TCP probe and the authenticated check each use up to the service `timeoutMs`. The user name is required for PostgreSQL, MySQL and MariaDB. For PostgreSQL the database name defaults to the user name; for MySQL and MariaDB no database is selected when it is empty. `database-authentication-method-rejected` means the server asked for the password in clear text, which Vivativo refuses for MySQL and MariaDB. For Redis and Valkey leave the user name empty to use password-only `AUTH`; the database name is ignored, and a server without a password cannot be verified. For MongoDB the user name is required and the database name is the authentication database (`admin` when empty); only `ping` is sent, over a direct connection. SQL Server uses SQL authentication (not Windows or Entra authentication), encrypts the connection without validating the self-signed certificate and uses `master` when no database is set. `database-protocol-unexpected` means the port did not answer like Redis. Connections are loopback only and do not use TLS. Readiness is checked at start and is not continuously monitored.

Maintainers can run the real-server test with Docker using `pnpm test:databases`. SQL Server runs only with `VIVATIVO_ACCEPT_MSSQL_EULA=Y`, which means you accept Microsoft's licence terms for that image. For each engine it publishes a throwaway container on a random loopback port and removes only that container.

## Docker Compose services

Use the `docker-compose` adapter to start a service that is already defined in a Compose file. Combine it with a `database` attachment when dependents need authenticated readiness:

```yaml
services:
  db-container:
    adapter: docker-compose
    compose:
      file: compose.yaml
      service: postgres
  db:
    adapter: database
    databaseEngine: postgresql
    mode: attach
    dependsOn:
      - service: db-container
        condition: started
    health:
      type: tcp
      host: 127.0.0.1
      port: 5432
```

**Generate Manifest Draft** proposes this pair for databases it finds in Compose files; the attachment is included only when the published port is a single literal value reachable on `127.0.0.1`. Add the application dependencies yourself.

Declare both names in the profile, and make the API depend on `db` with `condition: healthy`. `compose.file` is relative to the service `cwd` and must stay inside it.

- Vivativo runs `docker compose up --detach --wait --no-build --no-recreate --pull never <service>`. Build or pull images yourself first. Compose also starts that service's own `depends_on`.
- Docker must be running with a local engine; TCP and SSH contexts or `DOCKER_HOST` values are refused.
- **Stop Workspace** runs `docker compose stop` only for services that were not running before. Containers and volumes are kept. Services that were already running stay running.
- If another tool starts services of the same project while Vivativo is starting, they can be attributed to Vivativo. After a cancelled start, check `docker compose ps`: the engine may finish starting a container after the command is cancelled.
- Review the whole Compose file before approving: it can mount host paths or request privileges. Changes to it or to the adjacent `.env` require a new approval; files pulled in with `include` or `extends` are not tracked.

## Follow-up acceptance

- Authenticated readiness and disposable integration fixtures for the remaining engines, plus a PostGIS image fixture.
- Native database lifecycle, Compose service discovery and health detail.
- Explicit migration jobs with dependency gating and sanitized failures.
- SQLite read-only metadata inspection, without copying user data.
- Read-only schema inspection for SQL and NoSQL engines; no arbitrary write queries in the initial scope.
- Support non-default ports, multiple engines, independent database versions and isolated tenants.
- Never infer credentials from logs or expose environment contents. No automatic database installation, destructive reset, volume removal or schema changes.

PostgreSQL and MySQL/MariaDB retain P0 status under D03/D04. Additional engines extend the existing J05 scope; discovery can advance before full adapters. All actual engine readiness and preservation tests remain pending.

## Inspecting the structure

**Inspect Database Structure (Read-Only)** lists table and collection names, or the number of keys per Redis database, using the stored credential after you approve the connection. It can also list the tables, views and indexes of a SQLite file you choose. It never reads rows, documents, values or key names. A SQLite database in WAL mode may hold recent schema changes that are not yet in the main file.
