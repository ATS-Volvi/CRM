"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const dialect = queryInterface.sequelize.getDialect();
    if (dialect === "sqlite") {
      // SQLite stores Users.role as VARCHAR; no enum alteration needed.
      return;
    }

    // PostgreSQL: enum_Users_role was created unquoted, so PG stores it as lowercase
    // `enum_users_role`. Use unquoted identifier (matching 20261025000000) so it works
    // whether PG folded it to lowercase or not. Guard existence in case role is VARCHAR.
    const [typeRows] = await queryInterface.sequelize.query(
      `SELECT typname FROM pg_type WHERE typname = 'enum_users_role' OR typname = 'enum_Users_role' LIMIT 1`
    );
    if (!typeRows || typeRows.length === 0) {
      return;
    }

    const typname = typeRows[0].typname;
    const quotedType = typname === "enum_Users_role" ? '"enum_Users_role"' : "enum_users_role";

    await queryInterface.sequelize.query(
      `ALTER TYPE ${quotedType} ADD VALUE IF NOT EXISTS 'hse_officer'`
    );
    await queryInterface.sequelize.query(
      `ALTER TYPE ${quotedType} ADD VALUE IF NOT EXISTS 'technician'`
    );
  },

  async down() {
    // PostgreSQL does not support removing individual ENUM values safely
    // without recreating the type. Leave values in place on rollback so
    // existing rows are never broken.
  },
};
