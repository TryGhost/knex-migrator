const sinon = require('sinon');
const KnexMigrator = require('../../lib');
const utils = require('../../lib/utils');

describe('Unit: _rollback', function () {
    afterEach(function () {
        sinon.restore();
    });

    it('manual rollback', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(true);
                expect(tasks[1].down.called).toEqual(true);
            });
    });

    it('rollback caused by an error during migration', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
                task: tasks[0],
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(true);
                expect(tasks[1].down.called).toEqual(false);
            });
    });

    it('rollback caused by an error during migration', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
                config: {
                    transaction: true,
                },
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
                task: tasks[0],
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.called).toEqual(false);
            });
    });

    it('rollback caused by an error during migration', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '3-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '4-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
                task: tasks[2],
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(true);
                expect(tasks[1].down.called).toEqual(true);
                expect(tasks[2].down.called).toEqual(true);
                expect(tasks[3].down.called).toEqual(false);
            });
    });

    it('aborts with irreversible migrations in manual rollback', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '3.0',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                config: { irreversible: true },
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '3-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '2.31',
            })
            .then(function () {
                expect.unreachable();
            })
            .catch((err) => {
                expect(err).toEqual(expect.anything());
                expect(err.errorType).toEqual('IrreversibleMigrationError');
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.called).toEqual(false);
                expect(tasks[2].down.called).toEqual(false);
            });
    });

    it('aborts with irreversible migrations in automatical failure rollback', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '3.0',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                config: { irreversible: true },
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '3-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '2.31',
                task: tasks[2],
            })
            .then(function () {
                expect.unreachable();
            })
            .catch((err) => {
                expect(err).toEqual(expect.anything());
                expect(err.errorType).toEqual('IrreversibleMigrationError');
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.called).toEqual(false);
                expect(tasks[2].down.called).toEqual(false);
            });
    });

    it('aborts when the failed run executed an irreversible migration', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '3.0',
            },
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
            {
                config: { irreversible: true },
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '2.31',
                executedTasks: tasks,
            })
            .then(function () {
                expect.unreachable();
            })
            .catch((err) => {
                expect(err.errorType).toEqual('IrreversibleMigrationError');
                expect(utils.readTasks.called).toEqual(false);
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.called).toEqual(false);
            });
    });

    it('only rolls back tasks the failed run executed', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '3.0',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub().resolves(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-applied-earlier',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-executed',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '3-failed',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '4-not-reached',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '2.31',
                executedTasks: [tasks[1], tasks[2]],
            })
            .then(function () {
                expect(utils.readTasks.called).toEqual(false);
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.calledOnce).toEqual(true);
                expect(tasks[2].down.calledOnce).toEqual(true);
                expect(tasks[2].down.calledBefore(tasks[1].down)).toEqual(true);
                expect(tasks[3].down.called).toEqual(false);
            });
    });

    it('ignores irreversible migrations the failed run did not execute', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '3.0',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub().resolves(),
            }),
        });

        const tasks = [
            {
                config: { irreversible: true },
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-applied-earlier',
            },
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '2-executed',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '2.31',
                executedTasks: [tasks[1]],
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(false);
                expect(tasks[1].down.calledOnce).toEqual(true);
            });
    });

    it('skips requested rollback tasks', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub().resolves(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
                skippedTasks: {
                    '1.10': ['1-something'],
                },
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(false);
            });
    });

    it('limits rollback to selected tasks', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub().resolves(),
            }),
        });

        const tasks = [
            {
                up: sinon.stub(),
                down: sinon.stub().resolves(),
                name: '1-something',
            },
        ];

        sinon.stub(utils, 'readTasks').returns(tasks);

        return knexMigrator
            ._rollback({
                version: '1.10',
                onlyTasks: ['2-something'],
            })
            .then(function () {
                expect(tasks[0].down.called).toEqual(false);
            });
    });

    it('rolls back transaction-enabled tasks inside a transaction', function () {
        const knexMigrator = new KnexMigrator({
            knexMigratorConfig: {
                database: {},
                migrationPath: 'location',
                currentVersion: '1.9',
            },
        });

        knexMigrator.connection = sinon.stub().returns({
            where: sinon.stub().returns({
                delete: sinon.stub().resolves(),
            }),
        });

        const txn = {};
        const task = {
            config: {
                transaction: true,
            },
            up: sinon.stub(),
            down: sinon.stub().resolves(),
            name: '1-something',
        };

        sinon.stub(utils, 'readTasks').returns([task]);
        sinon
            .stub(require('../../lib/database'), 'createTransaction')
            .callsFake(function (connection, callback) {
                return callback(txn);
            });

        return knexMigrator
            ._rollback({
                version: '1.10',
            })
            .then(function () {
                expect(task.down.calledWith({ transacting: txn })).toEqual(true);
            });
    });
});
