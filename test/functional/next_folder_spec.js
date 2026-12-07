const path = require('path'),
    rimraf = require('rimraf'),
    fs = require('fs'),
    KnexMigrator = require('../../lib'),
    testUtils = require('../utils');

describe('knex-migrator next folder', function () {
    let knexMigrator,
        migrationPath = path.join(__dirname, '..', 'assets', 'migrations_9'),
        migratorConfigPath = path.join(__dirname, '..', 'assets', 'MigratorConfig.js'),
        versionsFolder = path.join(migrationPath, 'versions'),
        connection;

    const newMigrator = function () {
        return new KnexMigrator({ knexMigratorFilePath: path.join(__dirname, '..', 'assets') });
    };

    const writeMigration = function (folder, file, name) {
        fs.mkdirSync(path.join(versionsFolder, folder), { recursive: true });
        fs.writeFileSync(
            path.join(versionsFolder, folder, file),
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

    // Migrations in the order they ran
    const migrationNames = async function () {
        const migrations = await connection('migrations').whereNot('version', 'init').orderBy('id');
        return migrations.map((migration) => `${migration.version}/${migration.name}`);
    };

    beforeAll(function () {
        if (fs.existsSync(versionsFolder)) {
            rimraf.sync(versionsFolder);
        }

        testUtils.writeMigratorConfig({
            migratorConfigPath: migratorConfigPath,
            migrationPath: migrationPath,
            currentVersion: '1.0',
            nextVersion: '1.1',
        });

        knexMigrator = newMigrator();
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

    it('ignores the next folder without nextVersion', async function () {
        await knexMigrator.init();

        writeMigration('1.0', '1-released.js', 'released');
        writeMigration('next', '1-unreleased.js', 'unreleased');

        knexMigrator.nextVersion = undefined;

        try {
            await knexMigrator.migrate();
        } finally {
            knexMigrator.nextVersion = '1.1';
        }

        expect(await userNames()).toEqual(['released']);
        expect(await migrationNames()).toEqual(['1.0/1-released.js']);
    });

    it('runs the next folder without force and records it under nextVersion', async function () {
        await expect(knexMigrator.isDatabaseOK()).rejects.toMatchObject({
            code: 'DB_NEEDS_MIGRATION',
        });

        await knexMigrator.migrate();

        expect(await userNames()).toEqual(['released', 'unreleased']);
        expect(await migrationNames()).toEqual(['1.0/1-released.js', '1.1/1-unreleased.js']);
        await knexMigrator.isDatabaseOK();
    });

    it('runs the next folder after the numbered folders', async function () {
        writeMigration('next', '2-unreleased.js', 'unreleased-2');
        writeMigration('1.0', '2-released.js', 'released-2');

        await knexMigrator.migrate();

        expect(await migrationNames()).toEqual([
            '1.0/1-released.js',
            '1.1/1-unreleased.js',
            '1.0/2-released.js',
            '1.1/2-unreleased.js',
        ]);
    });

    it('rolls back the next folder', async function () {
        await knexMigrator.rollback({ force: true, version: '1.0' });

        expect(await userNames()).toEqual(['released', 'released-2']);
        expect(await migrationNames()).toEqual(['1.0/1-released.js', '1.0/2-released.js']);

        await knexMigrator.migrate();

        expect(await userNames()).toEqual(['released', 'released-2', 'unreleased', 'unreleased-2']);
    });

    it('fails when the next folder and the nextVersion folder both exist', function () {
        writeMigration('1.1', '3-other.js', 'other');

        try {
            expect(function () {
                newMigrator();
            }).toThrow('Found both versions/next and versions/1.1.');
        } finally {
            rimraf.sync(path.join(versionsFolder, '1.1'));
        }
    });

    it('fails when nextVersion is not a string', function () {
        expect(function () {
            new KnexMigrator({
                knexMigratorConfig: {
                    database: {},
                    migrationPath: migrationPath,
                    currentVersion: '1.0',
                    nextVersion: 1.1,
                },
            });
        }).toThrow('needs to export nextVersion as a string');
    });

    it('treats a next folder without migrations as missing', async function () {
        const parkedNext = path.join(migrationPath, 'next-parked');

        fs.mkdirSync(path.join(versionsFolder, '1.1'));
        fs.renameSync(path.join(versionsFolder, 'next'), parkedNext);
        fs.mkdirSync(path.join(versionsFolder, 'next'));
        fs.writeFileSync(path.join(versionsFolder, 'next', '.DS_Store'), '');

        try {
            newMigrator();
            expect(knexMigrator._readVersionFolders()).not.toContain('next');
            expect(knexMigrator._versionFolder('1.1')).toEqual('1.1');
        } finally {
            rimraf.sync(path.join(versionsFolder, 'next'));
            rimraf.sync(path.join(versionsFolder, '1.1'));
            fs.renameSync(parkedNext, path.join(versionsFolder, 'next'));
        }

        expect(knexMigrator._versionFolder('1.1')).toEqual('next');
    });

    it('does not run the migrations again after a release moves them', async function () {
        const usersBefore = await userNames();

        // The release: next becomes 1.1, and the code moves on to 1.1 with 1.2 as the next version
        fs.renameSync(path.join(versionsFolder, 'next'), path.join(versionsFolder, '1.1'));
        knexMigrator.currentVersion = '1.1';
        knexMigrator.nextVersion = '1.2';

        await knexMigrator.isDatabaseOK();
        await knexMigrator.migrate();

        expect(await userNames()).toEqual(usersBefore);
        expect(await migrationNames()).toHaveLength(4);
    });

    it('records the next folder under nextVersion on init', async function () {
        writeMigration('next', '1-newer.js', 'newer');

        await knexMigrator.reset({ force: true });
        await knexMigrator.init();

        expect(await migrationNames()).toEqual([
            '1.0/1-released.js',
            '1.0/2-released.js',
            '1.1/1-unreleased.js',
            '1.1/2-unreleased.js',
            '1.2/1-newer.js',
        ]);
        await knexMigrator.isDatabaseOK();
    });

    it('does not record the next folder on init without nextVersion', async function () {
        knexMigrator.nextVersion = undefined;

        try {
            await knexMigrator.reset({ force: true });
            await knexMigrator.init();
            await knexMigrator.isDatabaseOK();
        } finally {
            knexMigrator.nextVersion = '1.2';
        }

        expect(await migrationNames()).toEqual([
            '1.0/1-released.js',
            '1.0/2-released.js',
            '1.1/1-unreleased.js',
            '1.1/2-unreleased.js',
        ]);
    });

    it('runs the next folder last when nextVersion is a whole number', async function () {
        writeMigration('1.1', '3-released.js', 'released-3');
        knexMigrator.nextVersion = '2';

        await knexMigrator.migrate();

        expect((await migrationNames()).slice(-2)).toEqual(['1.1/3-released.js', '2/1-newer.js']);
    });
});
