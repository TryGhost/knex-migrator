# knex-migrator

`knex-migrator` is a database migration library and CLI built on [Knex](https://knexjs.org/) for projects that need ordered init scripts, versioned migrations, health checks, locking, and rollback support.

It is maintained by Ghost and is used by [Ghost](https://github.com/TryGhost/Ghost) to run schema setup and migrations in production.

## Features

- JavaScript API and CLI commands
- Separate database initialization and migration flows
- Database creation for MySQL-compatible targets
- Migration hooks for `init` and `migrate`
- Health checks against the current schema version
- Rollback to a previous migration version
- Automatic rollback when a migration fails
- Migration locking to avoid parallel runs
- Transaction support, including separate DML and DDL scripts
- Custom migration folder structure
- Debug logging with `DEBUG=knex-migrator:*`

## Install

```bash
pnpm add knex-migrator
```

`npm install knex-migrator --save` also works for npm-based projects. For global CLI usage:

```bash
npm install --global knex-migrator
```

## Requirements

- Node.js `^22.18.0 || ^24.14.1 || ^26.0.0`
- Knex `^2.4.2 || ^3.0.0`, installed alongside `knex-migrator` as a peer dependency. `knex-migrator` first tries to load `knex` from the project path passed with `--mgpath` or `knexMigratorFilePath`, then falls back to the `knex` resolvable from its own install location. Use the same Knex major for your migrations and `knex-migrator`; query builders from one major cannot be run by the other.
- A database client supported by this package: `mysql`, `mysql2`, `sqlite3`, or `better-sqlite3`

The `mysql` client name is accepted for backwards compatibility and is mapped to `mysql2`.

## Configuration

Add `MigratorConfig.js` to the project root that will run migrations. CLI commands load this file from the current working directory by default, or from the directory passed with `--mgpath`.

`MigratorConfig.cjs` and `MigratorConfig.mjs` are also supported and are resolved in that order after `MigratorConfig.js`. ESM configs (`.mjs`, or `.js`/`.cjs` in a `"type": "module"` package) are loaded synchronously, so they must export the config as the `default` export and must not use top-level `await`:

```js
// MigratorConfig.mjs
export default {
    database: { /* ... */ },
    migrationPath: '/path/to/project/migrations',
    currentVersion: '2.0'
};
```

A `default` export compiled to CommonJS, by tsc, Babel or a require hook such as tsx, is unwrapped the same way, so an ESM-syntax config still loads when a loader or build step turns it into CommonJS.

TypeScript configs are supported as `MigratorConfig.ts`, `MigratorConfig.cts`, and `MigratorConfig.mts`, resolved in that order after the JavaScript variants. They are loaded with Node's built-in type stripping, which every supported Node.js version enables by default, so they may only use [erasable TypeScript syntax](https://nodejs.org/api/typescript.html#type-stripping), and follow the same synchronous loading rules as ESM configs.

Wrap the config in `defineConfig` to have it type-checked against the expected shape. It returns the config unchanged and works from JavaScript configs too:

```ts
// MigratorConfig.ts
import { defineConfig } from 'knex-migrator';

export default defineConfig({
    database: {
        client: 'sqlite3',
        connection: {
            filename: '/path/to/database.sqlite'
        }
    },
    migrationPath: '/path/to/project/migrations',
    currentVersion: '2.0'
});
```

`.ts` files follow the module type of the nearest `package.json`, like `.js` files. The example above uses ESM syntax, so it works in a `"type": "module"` package or one with no `type` field. If your `package.json` sets `"type": "commonjs"`, name the file `MigratorConfig.mts` to keep the ESM syntax, or use `MigratorConfig.cts` with CommonJS syntax:

```ts
// MigratorConfig.cts
const { defineConfig } = require('knex-migrator');

module.exports = defineConfig({
    /* ... */
});
```

```js
module.exports = {
    database: {
        client: 'sqlite3',
        connection: {
            filename: '/path/to/database.sqlite'
        }
    },
    migrationPath: '/path/to/project/migrations',
    currentVersion: '2.0',
    subfolder: 'versions'
};
```

For MySQL:

```js
module.exports = {
    database: {
        client: 'mysql2',
        connection: {
            host: '127.0.0.1',
            user: 'root',
            password: 'root',
            database: 'example',
            charset: 'utf8mb4'
        }
    },
    migrationPath: '/path/to/project/migrations',
    currentVersion: '2.0'
};
```

`subfolder` is optional and defaults to `versions`.

### Unreleased migrations

Migrations that are not released yet can live in `versions/next` instead of a numbered folder, so they do not have to be moved when the release number changes. Set `nextVersion` to the version they will be released in. It must be a string, because a number such as `2.10` would lose its format:

```js
module.exports = {
    // ...
    currentVersion: '2.0',
    nextVersion: '2.1'
};
```

- `next` runs as part of the current version, after every numbered folder, and needs no `--force`.
- Its migrations are recorded under `nextVersion`. When a release moves the files into `versions/2.1`, they are already recorded there and do not run again.
- A release must move the files into the folder named by `nextVersion`. If they go into another folder, they run again.
- Changing `nextVersion` while `next` holds migrations has the same effect: databases that already ran them run them again under the new version.
- Without `nextVersion`, a `next` folder is ignored. A `next` folder without migration files is ignored too.

## Migration Structure

The default migration layout separates one-time init scripts from versioned migrations.

```text
project/
  migrations/
    hooks/
      init/
        index.js
      migrate/
        index.js
    init/
      1-add-tables.js
    versions/
      1.0/
        1-add-events-table.js
        2-normalise-settings.js
      2.0/
        1-add-timestamps-columns.js
```

Version folders are sorted in migration order. Each migration file can export `up`, `down`, and an optional `config` object.

```js
module.exports.config = {
    transaction: true
};

module.exports.up = async function up(options) {
    const connection = options.transacting || options.connection;

    await connection.schema.createTable('events', function (table) {
        table.increments('id').primary();
        table.string('name').notNullable();
    });
};

module.exports.down = async function down(options) {
    const connection = options.transacting || options.connection;

    await connection.schema.dropTable('events');
};
```

Write both `up` and `down` whenever possible so failed migrations and manual rollbacks can return the database to a known state. Avoid mixing DDL and DML in one transactional migration for MySQL because DDL statements use implicit commits.

Migrations can also be ES modules, exporting `up`, `down` and `config` either as named exports or together as the default export, including a default export compiled to CommonJS.

### TypeScript migrations

knex-migrator records each migration by file name. A TypeScript migration is recorded under the name of its compiled output (`.ts` as `.js`, `.mts` as `.mjs`, `.cts` as `.cjs`), so it keeps the same name whether it runs from source or from a build. When a folder holds both a source file and its compiled output, only the compiled file runs. Declaration files (`.d.ts`, `.d.mts`, `.d.cts`) are ignored.

Running `.ts` sources needs a loader such as [tsx](https://tsx.is), or Node's built-in type stripping, which every supported Node.js version enables by default. Type stripping only accepts erasable syntax, as with [TypeScript configs](#configuration).

Earlier releases recorded a TypeScript migration under its source name. If your `migrations` table has rows ending in `.ts`, `.mts` or `.cts`, rename each to its compiled name (for example `2-add-users.ts` to `2-add-users.js`) before upgrading. Otherwise those migrations are treated as new and run again.

## Hooks

Hooks live under `migrations/hooks/init` or `migrations/hooks/migrate`. Export any of these functions from the hook folder's `index.js`:

| Hook | When it runs |
| --- | --- |
| `before` | Before the command starts running scripts |
| `beforeEach` | Before each migration script |
| `afterEach` | After each migration script |
| `after` | After all scripts finish |
| `shutdown` | Before the migrator disconnects |

Hook functions receive the current Knex connection where applicable. `shutdown` receives `{executedFromShell}`.

## CLI

```bash
knex-migrator --help
```

```text
Usage: knex-migrator [options] [command]

Options:
  -v, --version       output the version number
  -h, --help          display help for command

Commands:
  init|i [config]     init db
  migrate|m [config]  migrate db
  reset|r             reset db
  health|h            health of db
  rollback|ro         rollbacks your db
  help [command]      display help for command
```

Common commands:

```bash
knex-migrator init --mgpath /path/to/project
knex-migrator migrate --mgpath /path/to/project
knex-migrator migrate --mgpath /path/to/project --v 2.0 --force
knex-migrator migrate --mgpath /path/to/project --init
knex-migrator rollback --mgpath /path/to/project --force --v 1.0
knex-migrator health --mgpath /path/to/project
knex-migrator reset --mgpath /path/to/project --force
```

`migrate --only <file>` can run one file within the target version when combined with `--v`. `init` supports `--only` and `--skip` for init scripts.

If a process exits while migrations are running, the migration lock may remain in place. Inspect the `migrations` and `migrations_lock` tables before forcing rollback or reset.

`health` passes when a version has more migrations in the database than files on disk, and logs a warning. This lets older code start on a database that a newer release already migrated.

## JavaScript API

```js
const KnexMigrator = require('knex-migrator');

const migrator = new KnexMigrator({
    knexMigratorFilePath: process.cwd()
});
```

You can also pass config directly:

```js
const migrator = new KnexMigrator({
    knexMigratorConfig: {
        database: {
            client: 'sqlite3',
            connection: {
                filename: '/path/to/database.sqlite'
            }
        },
        migrationPath: '/path/to/project/migrations',
        currentVersion: '2.0'
    }
});
```

Available methods:

- `init(options)`
- `migrate(options)`
- `rollback(options)`
- `reset(options)`
- `isDatabaseOK()`

TypeScript declarations ship with the package. Config, command options, migration files, and hooks are typed under the `KnexMigrator` namespace:

```ts
import KnexMigrator = require('knex-migrator');

export const config: KnexMigrator.Config = { /* ... */ };

const migration: KnexMigrator.Migration = {
    config: { transaction: true },
    async up({ transacting }) { /* ... */ },
};
```

Example:

```js
migrator.isDatabaseOK()
    .then(function () {
        // Database is initialized and migrated.
    })
    .catch(function (err) {
        if (err.code === 'DB_NOT_INITIALISED') {
            return migrator.init();
        }

        if (err.code === 'DB_NEEDS_MIGRATION') {
            return migrator.migrate();
        }

        throw err;
    });
```

## Development

This repo uses pnpm and Corepack.

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm lint
pnpm test
pnpm coverage
```

Useful test variants:

```bash
NODE_ENV=testing pnpm test
NODE_ENV=testing-better-sqlite3 pnpm test
NODE_ENV=testing-mysql pnpm test
```

CI runs linting, coverage on Node `22.18.0`, `24.14.1`, and the latest `26.x` across sqlite3, better-sqlite3, and MySQL 8, plus a Ghost consumer smoke test. The smoke test checks out Ghost, links this package into Ghost core, then runs Ghost init, health, rollback, migrate, and health checks through the CLI.

To run the Ghost smoke locally, place a Ghost checkout next to this repo or set `GHOST_CORE_PATH`:

```bash
GHOST_CORE_PATH=/path/to/Ghost pnpm smoke:ghost
```

## Publish

```bash
pnpm ship
```

## License

Copyright (c) 2013-2026 Ghost Foundation. Released under the [MIT license](LICENSE).
