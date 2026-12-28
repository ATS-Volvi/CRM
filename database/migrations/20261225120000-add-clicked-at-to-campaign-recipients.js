'use strict';

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const tableInfo = await queryInterface.describeTable('CampaignRecipients').catch(() => null);
    if (tableInfo && !tableInfo.clickedAt) {
      await queryInterface.addColumn('CampaignRecipients', 'clickedAt', {
        type: Sequelize.DATE,
        allowNull: true,
      }).catch(() => {});
    }
  },

  async down(queryInterface) {
    const tableInfo = await queryInterface.describeTable('CampaignRecipients').catch(() => null);
    if (tableInfo && tableInfo.clickedAt) {
      await queryInterface.removeColumn('CampaignRecipients', 'clickedAt').catch(() => {});
    }
  }
};
