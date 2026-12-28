'use strict';

module.exports = {
  up: async (queryInterface, Sequelize) => {
    const tableInfo = await queryInterface.describeTable('SiteFacilities').catch(() => null);
    if (!tableInfo) return;

    const columnsToAdd = [
      { name: 'area', def: { type: Sequelize.STRING, allowNull: true } },
      { name: 'region', def: { type: Sequelize.STRING, allowNull: true } },
      { name: 'nearestSiteLocationId', def: { type: Sequelize.UUID, allowNull: true } },
      { name: 'mapLinkOrCoordinates', def: { type: Sequelize.TEXT, allowNull: true } },
      { name: 'notes', def: { type: Sequelize.TEXT, allowNull: true } },
      { name: 'sortOrder', def: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 } },
    ];

    for (const col of columnsToAdd) {
      if (!tableInfo[col.name]) {
        await queryInterface.addColumn('SiteFacilities', col.name, col.def);
      }
    }
  },

  down: async (queryInterface) => {
    const tableInfo = await queryInterface.describeTable('SiteFacilities').catch(() => null);
    if (!tableInfo) return;

    const cols = ['sortOrder', 'notes', 'mapLinkOrCoordinates', 'nearestSiteLocationId', 'region', 'area'];
    for (const name of cols) {
      if (tableInfo[name]) {
        await queryInterface.removeColumn('SiteFacilities', name).catch(() => {});
      }
    }
  },
};
