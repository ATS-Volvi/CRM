import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "@nexus-crm/database";
import { ensureFaceStorefrontCatalogSynced, STOREFRONT_FACE_CURATION_KEY } from "../../src/services/faceCatalogSyncService";
import { getPublicStorefrontCatalog, saveStorefrontCategoryImages } from "../../src/services/campaignMessageService";
import { mergePriceBookStorefrontMeta } from "../../src/utils/priceBookMeta";

let isolated: Sequelize;

async function setupIsolatedDb() {
  isolated = new Sequelize({ dialect: "sqlite", storage: ":memory:", logging: false });
  const m: any = (sequelize as any).models;
  const origModels = { ...m };

  const Requirement = isolated.define("Requirement", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    category: { type: DataTypes.STRING, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  });

  const LineItem = isolated.define("LineItem", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    requirementId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    unit: { type: DataTypes.STRING, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    defaultQuantity: { type: DataTypes.INTEGER, defaultValue: 1 },
    price: { type: DataTypes.FLOAT, defaultValue: 0 },
    unitCost: { type: DataTypes.FLOAT, defaultValue: 0 }
  });

  const PriceBookEntry = isolated.define("PriceBookEntry", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    sku: { type: DataTypes.STRING, allowNull: false, unique: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    unitPrice: { type: DataTypes.FLOAT, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: true },
    minPrice: { type: DataTypes.FLOAT, allowNull: true },
    maxPrice: { type: DataTypes.FLOAT, allowNull: true },
    segmentPricing: { type: DataTypes.TEXT, defaultValue: "{}" },
    startDate: { type: DataTypes.DATE, allowNull: true },
    endDate: { type: DataTypes.DATE, allowNull: true }
  });

  const WorkspaceSetting = isolated.define("WorkspaceSetting", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    key: { type: DataTypes.STRING, allowNull: false, unique: true },
    value: { type: DataTypes.TEXT, allowNull: true },
    description: { type: DataTypes.STRING, allowNull: true },
    updatedBy: { type: DataTypes.STRING, allowNull: true }
  });

  await isolated.sync();
  m.Requirement = Requirement;
  m.LineItem = LineItem;
  m.PriceBookEntry = PriceBookEntry;
  m.WorkspaceSetting = WorkspaceSetting;

  return () => {
    Object.assign(m, origModels);
  };
}

test("FACE Master Catalog Sync & Storefront Curation", async () => {
  const restore = await setupIsolatedDb();
  try {
    const models: any = sequelize.models;

    // Seed pre-existing non-FACE entries (legacy SaaS NEX-* and generic BOM)
    const saasId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: saasId,
      sku: "NEX-AI-003",
      name: "Nexus Predictive AI & Forecasting Module",
      description: "Legacy SaaS seed",
      unitPrice: 4500,
      category: "AI Addons",
      segmentPricing: "{}"
    });
    await models.PriceBookEntry.create({
      id: crypto.randomUUID(),
      sku: "GYM-208",
      name: "Treadmill",
      description: "Generic gym equipment",
      unitPrice: 8000,
      category: "Gym / Fitness Equipment Setup",
      segmentPricing: "{}"
    });

    // 1. Run startup sync (simulates fresh cloud/Render deploy missing all 51 LI-* items)
    const firstRun = await ensureFaceStorefrontCatalogSynced();
    assert.equal(firstRun.requirementsCreated, 11);
    assert.equal(firstRun.lineItemsCreated, 51);
    assert.equal(firstRun.priceBookCreated, 51);
    assert.equal(firstRun.curatedApplied, true);
    assert.equal(firstRun.shownFaceCount, 51);
    assert.equal(firstRun.hiddenNonFaceCount, 2);

    // 2. Public catalog should now expose strictly the 51 FACE items (no NEX-* or GYM-208)
    const pubCatalog = await getPublicStorefrontCatalog();
    assert.equal(pubCatalog.products.length, 51);
    assert.equal(pubCatalog.categories.length, 11);
    assert.equal(pubCatalog.products.some((p: any) => p.sku.startsWith("NEX-")), false);
    assert.equal(pubCatalog.products.some((p: any) => p.sku === "GYM-208"), false);

    // Verify clean untruncated LI-014 name & varied SKU visual fallback
    const pump = pubCatalog.products.find((p: any) => p.sku === "LI-014");
    assert.ok(pump);
    assert.ok(pump.name.includes("10 bar - Lump Sum (2 weeks)"));
    assert.equal(pump.imageUrl, "/catalog-categories/water-plant.jpg");

    const acUnit = pubCatalog.products.find((p: any) => p.sku === "LI-004");
    assert.equal(acUnit.imageUrl, "/catalog-categories/electrical-hvac.jpg");

    // 3. Re-enabling an item as admin is respected on subsequent restarts (marker prevents overwrite)
    const saasRow = await models.PriceBookEntry.findByPk(saasId);
    await saasRow.update({
      segmentPricing: mergePriceBookStorefrontMeta(saasRow.segmentPricing, { showOnStorefront: true })
    });
    const secondRun = await ensureFaceStorefrontCatalogSynced();
    assert.equal(secondRun.curatedApplied, false);
    assert.equal(secondRun.priceBookCreated, 0);

    const marker = await models.WorkspaceSetting.findOne({ where: { key: STOREFRONT_FACE_CURATION_KEY } });
    assert.ok(marker);

    // 4. Custom admin category photo override beats per-SKU default
    await saveStorefrontCategoryImages({ "Portable Cabins - Sale & Modification": "/api/v1/campaign-assets/custom-cabin.jpg" });
    const afterOverride = await getPublicStorefrontCatalog();
    const acAfter = afterOverride.products.find((p: any) => p.sku === "LI-004");
    assert.equal(acAfter.imageUrl, "/api/v1/campaign-assets/custom-cabin.jpg");
  } finally {
    restore();
    await isolated.close();
  }
});
