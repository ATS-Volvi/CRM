"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const usersTable = await queryInterface.describeTable("Users");

    if (!usersTable.additionalRoles) {
      await queryInterface.addColumn("Users", "additionalRoles", {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: [],
      });
    }

    if (!usersTable.roleDelegationExpiresAt) {
      await queryInterface.addColumn("Users", "roleDelegationExpiresAt", {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }

    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === "string" ? t : t.tableName));
    if (!tableNames.includes("SystemConfigs")) {
      await queryInterface.createTable("SystemConfigs", {
        key: {
          type: Sequelize.STRING,
          primaryKey: true,
          allowNull: false,
        },
        value: {
          type: Sequelize.JSON,
          allowNull: false,
          defaultValue: {},
        },
        updatedById: {
          type: Sequelize.UUID,
          allowNull: true,
        },
        createdAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
        },
        updatedAt: {
          type: Sequelize.DATE,
          allowNull: false,
          defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
        },
      });
    }
  },

  async down(queryInterface) {
    const usersTable = await queryInterface.describeTable("Users");
    if (usersTable.roleDelegationExpiresAt) {
      await queryInterface.removeColumn("Users", "roleDelegationExpiresAt");
    }
    if (usersTable.additionalRoles) {
      await queryInterface.removeColumn("Users", "additionalRoles");
    }
    const tables = await queryInterface.showAllTables();
    const tableNames = tables.map((t) => (typeof t === "string" ? t : t.tableName));
    if (tableNames.includes("SystemConfigs")) {
      await queryInterface.dropTable("SystemConfigs");
    }
  },
};
