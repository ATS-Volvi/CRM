import test from "node:test";
import assert from "node:assert/strict";
import crypto from "crypto";
import { Sequelize, DataTypes } from "sequelize";
import { sequelize } from "@nexus-crm/database";
import {
  ensureFaceStorefrontCatalogSynced,
  STOREFRONT_FACE_CURATION_KEY,
  STOREFRONT_FACE_PURGE_KEY
} from "../../src/services/faceCatalogSyncService";
import {
  getPublicStorefrontCatalog,
  saveStorefrontCategoryImages
} from "../../src/services/campaignMessageService";
import {
  extractPriceBookStorefrontMeta,
  mergePriceBookStorefrontMeta
} from "../../src/utils/priceBookMeta";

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

  const ConstructionItem = isolated.define("ConstructionItem", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    lineItemId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: true }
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

  const QuoteLineItem = isolated.define("QuoteLineItem", {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quoteId: { type: DataTypes.UUID, allowNull: false },
    productId: { type: DataTypes.UUID, allowNull: true },
    catalogItemId: { type: DataTypes.UUID, allowNull: true }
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
  m.ConstructionItem = ConstructionItem;
  m.PriceBookEntry = PriceBookEntry;
  m.QuoteLineItem = QuoteLineItem;
  m.WorkspaceSetting = WorkspaceSetting;

  return () => {
    Object.assign(m, origModels);
  };
}

test("FACE Master Catalog Sync & Safe Master Data Purge", async () => {
  const restore = await setupIsolatedDb();
  try {
    const models: any = sequelize.models;

    // Seed unneeded Construction BOM Requirement -> LineItem -> ConstructionItem
    const gymReqId = crypto.randomUUID();
    const gymLiId = crypto.randomUUID();
    await models.Requirement.create({
      id: gymReqId,
      name: "Gym / Fitness Equipment Setup",
      category: "Gym / Fitness Equipment Setup",
      isActive: true
    });
    await models.LineItem.create({
      id: gymLiId,
      requirementId: gymReqId,
      name: "Treadmill",
      unit: "nos",
      defaultQuantity: 1
    });
    await models.ConstructionItem.create({
      id: crypto.randomUUID(),
      lineItemId: gymLiId,
      name: "Treadmill",
      category: "equipment"
    });

    // Seed pre-existing non-FACE PriceBook entries: 1 referenced by a Quote, 1 unreferenced
    const refSaasId = crypto.randomUUID();
    const unrefGymId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: refSaasId,
      sku: "NEX-AI-003",
      name: "Nexus Predictive AI & Forecasting Module",
      description: "Legacy SaaS seed",
      unitPrice: 4500,
      category: "AI Addons",
      segmentPricing: "{}"
    });
    await models.QuoteLineItem.create({
      id: crypto.randomUUID(),
      quoteId: crypto.randomUUID(),
      productId: refSaasId
    });
    await models.PriceBookEntry.create({
      id: unrefGymId,
      sku: "GYM-208",
      name: "Treadmill",
      description: "Generic gym equipment",
      unitPrice: 8000,
      category: "Gym / Fitness Equipment Setup",
      segmentPricing: "{}"
    });

    // 1. Run startup sync & purge
    const firstRun = await ensureFaceStorefrontCatalogSynced();
    assert.equal(firstRun.requirementsCreated, 11);
    assert.equal(firstRun.lineItemsCreated, 51);
    assert.equal(firstRun.priceBookCreated, 51);
    assert.equal(firstRun.purgeApplied, true);
    assert.equal(firstRun.requirementsDeleted, 1);
    assert.equal(firstRun.lineItemsDeleted, 1);
    assert.equal(firstRun.constructionItemsDeleted, 1);
    assert.equal(firstRun.priceBookDeleted, 1); // GYM-208 deleted permanently
    assert.equal(firstRun.priceBookArchived, 1); // NEX-AI-003 archived cleanly for FK safety
    assert.equal(firstRun.curatedApplied, true);
    assert.equal(firstRun.shownFaceCount, 50);

    // Remaining Master Data counts (LI-024 stays active in DB for internal quotes, hidden on /catalog)
    assert.equal(await models.Requirement.count(), 11);
    assert.equal(await models.LineItem.count(), 51);
    assert.equal(await models.ConstructionItem.count(), 0);
    assert.equal(await models.PriceBookEntry.count(), 52); // 51 FACE + 1 archived FK-referenced row
    assert.equal(await models.PriceBookEntry.findByPk(unrefGymId), null);

    const archivedRow = await models.PriceBookEntry.findByPk(refSaasId);
    const archivedMeta = extractPriceBookStorefrontMeta(archivedRow);
    assert.equal(archivedMeta.isActive, false);
    assert.equal(archivedMeta.showOnStorefront, false);

    // 2. Public catalog exposes strictly the 50 standalone FACE items (excluding LI-024 add-on) + categoryImages map
    const pubCatalog = await getPublicStorefrontCatalog();
    assert.equal(pubCatalog.products.length, 50);
    assert.equal(pubCatalog.categories.length, 11);
    assert.ok(pubCatalog.categoryImages);
    assert.equal(pubCatalog.categoryImages["Water Supply"], "/catalog-categories/water-tanker.jpg");
    assert.equal(pubCatalog.categoryImages["Camp Accommodation & Catering"], "/catalog-categories/camp-compound.jpg");
    assert.equal(pubCatalog.products.some((p: any) => p.sku.startsWith("NEX-")), false);
    assert.equal(pubCatalog.products.some((p: any) => p.sku === "LI-024"), false);

    const expectedImgs: Record<string, string> = {
      "LI-001": "/catalog-categories/cabins.jpg",
      "LI-004": "/catalog-categories/electrical-hvac.jpg",
      "LI-005": "/catalog-categories/portable-toilet.jpg",
      "LI-009": "/catalog-categories/skid-loader.jpg",
      "LI-011": "/catalog-categories/boom-truck.jpg",
      "LI-012": "/catalog-categories/wheel-loader.jpg",
      "LI-013": "/catalog-categories/dump-truck.jpg",
      "LI-014": "/catalog-categories/industrial-pump.jpg",
      "LI-015": "/catalog-categories/fabrication.jpg",
      "LI-016": "/catalog-categories/camp-compound.jpg",
      "LI-025": "/catalog-categories/waste-rolloff.jpg",
      "LI-027": "/catalog-categories/waste-compactor.jpg",
      "LI-034": "/catalog-categories/hazmat-drums.jpg",
      "LI-040": "/catalog-categories/ewaste-recycling.jpg",
      "LI-041": "/catalog-categories/vacuum-tanker.jpg",
      "LI-044": "/catalog-categories/water-tanker.jpg",
      "LI-048": "/catalog-categories/boom-truck.jpg",
      "LI-051": "/catalog-categories/heavy-haulage.jpg"
    };
    for (const [sku, expectedImg] of Object.entries(expectedImgs)) {
      const item = pubCatalog.products.find((p: any) => p.sku === sku);
      assert.ok(item, `Missing ${sku} in catalog`);
      assert.equal(item.imageUrl, expectedImg);
    }

    // 3. Subsequent custom entries & admin toggles are preserved across restarts
    const customId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: customId,
      sku: "CUSTOM-001",
      name: "Custom Site Fence",
      description: "Admin-created item",
      unitPrice: 150,
      category: "Custom",
      segmentPricing: mergePriceBookStorefrontMeta("{}", { showOnStorefront: true, isActive: true })
    });
    const secondRun = await ensureFaceStorefrontCatalogSynced();
    assert.equal(secondRun.purgeApplied, false);
    assert.equal(secondRun.curatedApplied, false);
    assert.ok(await models.PriceBookEntry.findByPk(customId));

    assert.ok(await models.WorkspaceSetting.findOne({ where: { key: STOREFRONT_FACE_CURATION_KEY } }));
    assert.ok(await models.WorkspaceSetting.findOne({ where: { key: STOREFRONT_FACE_PURGE_KEY } }));

    // 4. Custom admin category photo override beats per-SKU default
    await saveStorefrontCategoryImages({
      "Portable Cabins - Sale & Modification": "/api/v1/campaign-assets/custom-cabin.jpg"
    });
    const afterOverride = await getPublicStorefrontCatalog();
    const acAfter = afterOverride.products.find((p: any) => p.sku === "LI-004");
    assert.equal(acAfter.imageUrl, "/api/v1/campaign-assets/custom-cabin.jpg");
  } finally {
    restore();
    await isolated.close();
  }
});
