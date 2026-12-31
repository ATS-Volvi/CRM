"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const dialect = queryInterface.sequelize.getDialect();
    if (dialect === "sqlite") {
      // SQLite stores Users.role as VARCHAR; no enum alteration needed.
      return;
    }

    // PostgreSQL: ADD VALUE IF NOT EXISTS is idempotent and must run outside
    // a transaction block on older PG versions.
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'hse_officer'`
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'technician'`
    );
  },

  async down() {
    // PostgreSQL does not support removing individual ENUM values safely
    // without recreating the type. Leave values in place on rollback so
    // existing rows are never broken.
  },
};
