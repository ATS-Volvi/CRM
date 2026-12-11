import { Database, sequelize, ProjectSiteLocation } from "@nexus-crm/database";
import { DEFAULT_SAUDI_LOCATIONS } from "../controllers/projectLocationController";
import { ensureFaceStorefrontCatalogSynced } from "../services/faceCatalogSyncService";

export async function seedFaceMasterData() {
  console.log("Starting FACE Master Data Seeding...");
  await Database.createConnection();

  // 1. Seed Project Site Locations
  if (sequelize.models.ProjectSiteLocation) {
    await sequelize.models.ProjectSiteLocation.sync();
    for (const loc of DEFAULT_SAUDI_LOCATIONS) {
      const existing = await ProjectSiteLocation.findOne({ where: { name: loc.name } });
      if (!existing) {
        await ProjectSiteLocation.create(loc);
        console.log(`[Location] Created: ${loc.name}`);
      } else {
        await existing.update(loc);
      }
    }
  }

  // 2. Sync 11 Categories, 51 Line Items, 51 PriceBookEntries, and curate storefront
  const summary = await ensureFaceStorefrontCatalogSynced({ forceCuration: true });
  console.log(
    `✅ FACE Master Data Sync complete: ${JSON.stringify(summary)} | ${DEFAULT_SAUDI_LOCATIONS.length} Project Sites.`
  );
  return summary;
}

if (require.main === module) {
  seedFaceMasterData()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error("Seeding failed:", err);
      process.exit(1);
    });
}
