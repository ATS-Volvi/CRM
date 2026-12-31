"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("ServiceAppointments");

    if (!table.completionNotes) {
      await queryInterface.addColumn("ServiceAppointments", "completionNotes", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    if (!table.completionPhotos) {
      await queryInterface.addColumn("ServiceAppointments", "completionPhotos", {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: [],
      });
    }

    if (!table.customerSignature) {
      await queryInterface.addColumn("ServiceAppointments", "customerSignature", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }

    if (!table.signedByName) {
      await queryInterface.addColumn("ServiceAppointments", "signedByName", {
        type: Sequelize.STRING,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable("ServiceAppointments");
    if (table.signedByName) {
      await queryInterface.removeColumn("ServiceAppointments", "signedByName");
    }
    if (table.customerSignature) {
      await queryInterface.removeColumn("ServiceAppointments", "customerSignature");
    }
    if (table.completionPhotos) {
      await queryInterface.removeColumn("ServiceAppointments", "completionPhotos");
    }
    if (table.completionNotes) {
      await queryInterface.removeColumn("ServiceAppointments", "completionNotes");
    }
  },
};
