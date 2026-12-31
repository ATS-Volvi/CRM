'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('ServiceResources');
    if (!tableInfo.coverageLocations) {
      await queryInterface.addColumn('ServiceResources', 'coverageLocations', {
        type: Sequelize.JSON,
        allowNull: true,
        defaultValue: []
      });
    }
  },

  down: async (queryInterface) => {
    const tableInfo = await queryInterface.describeTable('ServiceResources');
    if (tableInfo.coverageLocations) {
      await queryInterface.removeColumn('ServiceResources', 'coverageLocations');
    }
  }
};
