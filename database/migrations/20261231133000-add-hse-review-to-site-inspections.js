"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("SiteInspections");

    if (!table.hseChecklist) {
      await queryInterface.addColumn("SiteInspections", "hseChecklist", {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: {},
      });
    }

    if (!table.hseRiskLevel) {
      await queryInterface.addColumn("SiteInspections", "hseRiskLevel", {
        type: Sequelize.STRING,
        allowNull: true,
      });
    }

    if (!table.hseNotes) {
      await queryInterface.addColumn("SiteInspections", "hseNotes", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    if (!table.hseReviewedById) {
      await queryInterface.addColumn("SiteInspections", "hseReviewedById", {
        type: Sequelize.UUID,
        allowNull: true,
      });
    }

    if (!table.hseReviewedAt) {
      await queryInterface.addColumn("SiteInspections", "hseReviewedAt", {
        type: Sequelize.DATE,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable("SiteInspections");
    if (table.hseReviewedAt) {
      await queryInterface.removeColumn("SiteInspections", "hseReviewedAt");
    }
    if (table.hseReviewedById) {
      await queryInterface.removeColumn("SiteInspections", "hseReviewedById");
    }
    if (table.hseNotes) {
      await queryInterface.removeColumn("SiteInspections", "hseNotes");
    }
    if (table.hseRiskLevel) {
      await queryInterface.removeColumn("SiteInspections", "hseRiskLevel");
    }
    if (table.hseChecklist) {
      await queryInterface.removeColumn("SiteInspections", "hseChecklist");
    }
  },
};
