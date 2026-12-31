"use strict";

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable("ServiceAppointments");

    if (!table.checkInLat) {
      await queryInterface.addColumn("ServiceAppointments", "checkInLat", {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      });
    }
    if (!table.checkInLng) {
      await queryInterface.addColumn("ServiceAppointments", "checkInLng", {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      });
    }
    if (!table.checkOutLat) {
      await queryInterface.addColumn("ServiceAppointments", "checkOutLat", {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      });
    }
    if (!table.checkOutLng) {
      await queryInterface.addColumn("ServiceAppointments", "checkOutLng", {
        type: Sequelize.DECIMAL(9, 6),
        allowNull: true,
      });
    }
    if (!table.statusReason) {
      await queryInterface.addColumn("ServiceAppointments", "statusReason", {
        type: Sequelize.TEXT,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable("ServiceAppointments");
    for (const col of ["statusReason", "checkOutLng", "checkOutLat", "checkInLng", "checkInLat"]) {
      if (table[col]) {
        await queryInterface.removeColumn("ServiceAppointments", col);
      }
    }
  },
};
