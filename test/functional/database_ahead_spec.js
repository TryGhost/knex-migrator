const path = require('path'),
    rimraf = require('rimraf'),
    fs = require('fs'),
    KnexMigrator = require('../../lib'),
    testUtils = require('../utils');

describe('knex-migrator on a database that is ahead of the code', function () {
    let knexMigrator,
        migrationPath = path.join(__dirname, '..', 'assets', 'migrations_9'),
        migratorConfigPath = path.join(__dirname, '..', 'assets', 'MigratorConfig.js'),
        versionsFolder = path.join(migrationPath, 'versions'),
        connection;

    const writeMigration = function (version, file, name) {
        const folder = path.join(versionsFolder, version);

        fs.mkdirSync(folder, { recursive: true });
        fs.writeFileSync(
            path.join(folder, file),
            testUtils.generateMigrationScript({
                up: `INSERT INTO users (name) VALUES('${name}');`,
                down: `DELETE FROM users WHERE name='${name}';`,
            }),
        );
    };

    const userNames = async function () {
        const users = await connection('users').orderBy('name');
        return users.map((user) => user.name);
    };

    beforeAll(function () {
        if (fs.existsSync(versionsFolder)) {
            rimraf.sync(versionsFolder);
        }

        testUtils.writeMigratorConfig({
            migratorConfigPath: migratorConfigPath,
            migrationPath: migrationPath,
            currentVersion: '1.0',
        });

        knexMigrator = new KnexMigrator({
            knexMigratorFilePath: path.join(__dirname, '..', 'assets'),
        });
    });

    beforeAll(function () {
        return knexMigrator.reset({ force: true });
    });

    beforeAll(function () {
        connection = testUtils.connect();
    });

    afterAll(async function () {
        if (connection) {
            await connection.destroy();
        }

        if (fs.existsSync(versionsFolder)) {
            rimraf.sync(versionsFolder);
        }

        if (fs.existsSync(migratorConfigPath)) {
            fs.unlinkSync(migratorConfigPath);

            for (const key of Object.keys(require.cache)) {
                if (key.match(/assets\/MigratorConfig\.js/)) {
                    delete require.cache[key];
                }
            }
        }
    });

    it('migrates with the newer code', async function () {
        await knexMigrator.init();

        writeMigration('1.0', '1-first.js', 'first');
        writeMigration('1.0', '2-second.js', 'second');
        await knexMigrator.migrate();

        expect(await userNames()).toEqual(['first', 'second']);
        await knexMigrator.isDatabaseOK();
    });

    it('passes the health check with the older code', async function () {
        // The older code does not have the second migration
        fs.unlinkSync(path.join(versionsFolder, '1.0', '2-second.js'));

        await knexMigrator.isDatabaseOK();
    });

    it('migrate does nothing with the older code', async function () {
        await knexMigrator.migrate();

        expect(await userNames()).toEqual(['first', 'second']);
        expect(await connection('migrations').where('version', '1.0')).toHaveLength(2);
    });

    it('still reports a database that is behind', async function () {
        writeMigration('1.0', '2-second.js', 'second');
        writeMigration('1.0', '3-third.js', 'third');

        await expect(knexMigrator.isDatabaseOK()).rejects.toMatchObject({
            code: 'DB_NEEDS_MIGRATION',
        });
    });
});
