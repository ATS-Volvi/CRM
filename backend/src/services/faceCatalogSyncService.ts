import crypto from "crypto";
import { Op } from "sequelize";
import { sequelize } from "@nexus-crm/database";
import {
  FACE_LINE_ITEMS,
  FACE_PRICE_BOOK_ENTRIES,
  FACE_REQUIREMENTS
} from "../data/faceMasterCatalog";
import {
  extractPriceBookStorefrontMeta,
  mergePriceBookStorefrontMeta,
  parsePriceBookSegmentPricing
} from "../utils/priceBookMeta";

export const STOREFRONT_FACE_CURATION_KEY = "storefront_face_catalog_curated_v1";
export const STOREFRONT_FACE_PURGE_KEY = "storefront_face_master_purged_v1";
export const STOREFRONT_FACE_ADDON_CLEANUP_KEY = "storefront_face_addon_cleanup_v1";

const STOREFRONT_HIDDEN_ADDON_SKUS = new Set(["LI-024"]);

export interface FaceCatalogSyncSummary {
  requirementsCreated: number;
  lineItemsCreated: number;
  priceBookCreated: number;
  priceBookNamesFixed: number;
  curatedApplied: boolean;
  hiddenNonFaceCount: number;
  shownFaceCount: number;
  purgeApplied: boolean;
  requirementsDeleted: number;
  lineItemsDeleted: number;
  constructionItemsDeleted: number;
  priceBookDeleted: number;
  priceBookArchived: number;
}

const collectReferencedPriceBookIds = async (models: any): Promise<Set<string>> => {
  const usedIds = new Set<string>();
  const addIds = (rows: any[], fields: string[]) => {
    for (const r of rows || []) {
      for (const f of fields) {
        if (r?.[f]) usedIds.add(String(r[f]));
      }
    }
  };

  if (models.QuoteLineItem) {
    const qRows = (await models.QuoteLineItem.findAll({
      attributes: ["productId", "catalogItemId"],
      raw: true
    }).catch(() => [])) as any[];
    addIds(qRows, ["productId", "catalogItemId"]);
  }
  if (models.InvoiceLineItem) {
    const iRows = (await models.InvoiceLineItem.findAll({
      attributes: ["productId"],
      raw: true
    }).catch(() => [])) as any[];
    addIds(iRows, ["productId"]);
  }
  if (models.WorkOrderLineItem) {
    const wRows = (await models.WorkOrderLineItem.findAll({
      attributes: ["priceBookEntryId"],
      raw: true
    }).catch(() => [])) as any[];
    addIds(wRows, ["priceBookEntryId"]);
  }
  if (models.FulfillmentItem) {
    const fRows = (await models.FulfillmentItem.findAll({
      attributes: ["productServiceId"],
      raw: true
    }).catch(() => [])) as any[];
    addIds(fRows, ["productServiceId"]);
  }
  if (models.BundleItem) {
    const bRows = (await models.BundleItem.findAll({
      attributes: ["productId"],
      raw: true
    }).catch(() => [])) as any[];
    addIds(bRows, ["productId"]);
  }

  return usedIds;
};

/**
 * Ensures all 11 FACE Industrial Service divisions (Requirements), 51 LineItems,
 * and 51 PriceBookEntries (LI-001..LI-051) exist in the active database (SQLite or PostgreSQL),
 * purges unneeded generic Construction/SaaS Master Data (archiving only FK-referenced historical PriceBook rows),
 * and runs one-time storefront curation so public /catalog and Master Data contain only clean FACE services.
 */
export async function ensureFaceStorefrontCatalogSynced(options?: {
  forceCuration?: boolean;
  forcePurge?: boolean;
}): Promise<FaceCatalogSyncSummary> {
  const models: any = sequelize.models || {};
  const summary: FaceCatalogSyncSummary = {
    requirementsCreated: 0,
    lineItemsCreated: 0,
    priceBookCreated: 0,
    priceBookNamesFixed: 0,
    curatedApplied: false,
    hiddenNonFaceCount: 0,
    shownFaceCount: 0,
    purgeApplied: false,
    requirementsDeleted: 0,
    lineItemsDeleted: 0,
    constructionItemsDeleted: 0,
    priceBookDeleted: 0,
    priceBookArchived: 0
  };

  if (!models.PriceBookEntry) {
    return summary;
  }

  // 1. Seed 11 FACE Requirements (Service Types)
  const reqIdByName = new Map<string, string>();
  if (models.Requirement) {
    for (const reqSeed of FACE_REQUIREMENTS) {
      const existingReq = (await models.Requirement.findOne({
        where: { name: reqSeed.name }
      }).catch(() => null)) as any;

      if (existingReq) {
        reqIdByName.set(reqSeed.name, String(existingReq.id));
      } else {
        const created = (await models.Requirement.create({
          id: crypto.randomUUID(),
          name: reqSeed.name,
          category: reqSeed.category,
          description: reqSeed.description,
          isActive: reqSeed.isActive
        })) as any;
        reqIdByName.set(reqSeed.name, String(created.id));
        summary.requirementsCreated++;
      }
    }
  }

  // 2. Seed 51 FACE LineItems (linked to their Service Type)
  if (models.LineItem) {
    for (const liSeed of FACE_LINE_ITEMS) {
      const requirementId = reqIdByName.get(liSeed.requirementName);
      if (!requirementId) continue;

      const existingLi = (await models.LineItem.findOne({
        where: { name: liSeed.name, requirementId }
      }).catch(() => null)) as any;

      if (!existingLi) {
        await models.LineItem.create({
          id: crypto.randomUUID(),
          requirementId,
          name: liSeed.name,
          unit: liSeed.unit,
          description: liSeed.description,
          defaultQuantity: liSeed.defaultQuantity,
          price: liSeed.price,
          unitCost: liSeed.unitCost
        });
        summary.lineItemsCreated++;
      }
    }
  }

  // 3. Seed/Repair 51 FACE PriceBookEntries (LI-001..LI-051)
  for (const pbSeed of FACE_PRICE_BOOK_ENTRIES) {
    const existingPbe = (await models.PriceBookEntry.findOne({
      where: { sku: pbSeed.sku }
    }).catch(() => null)) as any;

    if (!existingPbe) {
      await models.PriceBookEntry.create({
        id: crypto.randomUUID(),
        sku: pbSeed.sku,
        name: pbSeed.name,
        description: pbSeed.description,
        unitPrice: pbSeed.unitPrice,
        category: pbSeed.category,
        minPrice: pbSeed.minPrice,
        maxPrice: pbSeed.maxPrice,
        segmentPricing: JSON.stringify(pbSeed.segmentPricing)
      });
      summary.priceBookCreated++;
    } else if (existingPbe.name === pbSeed.legacyTruncatedName && existingPbe.name !== pbSeed.name) {
      const existingSeg = parsePriceBookSegmentPricing(existingPbe.segmentPricing);
      const mergedSeg = {
        ...pbSeed.segmentPricing,
        ...existingSeg
      };
      await existingPbe.update({
        name: pbSeed.name,
        segmentPricing: JSON.stringify(mergedSeg)
      });
      summary.priceBookNamesFixed++;
    }
  }

  // 4. One-time safe purge of unneeded non-FACE Master Data (Construction BOM & NEX-* SaaS demos)
  let alreadyPurged = false;
  if (models.WorkspaceSetting && !options?.forcePurge) {
    const purgeMarker = (await models.WorkspaceSetting.findOne({
      where: { key: STOREFRONT_FACE_PURGE_KEY }
    }).catch(() => null)) as any;
    alreadyPurged = Boolean(purgeMarker?.value);
  }

  if (!alreadyPurged) {
    const keptReqIds = Array.from(reqIdByName.values());
    const keptReqIdSet = new Set<string>(keptReqIds);

    let keptLineItemIds: string[] = [];
    if (models.LineItem && keptReqIds.length > 0) {
      const keptLis = (await models.LineItem.findAll({
        where: { requirementId: { [Op.in]: keptReqIds } },
        attributes: ["id"],
        raw: true
      }).catch(() => [])) as any[];
      keptLineItemIds = keptLis.map((l: any) => String(l.id));
    }

    // 4a. Delete non-FACE ConstructionItems
    if (models.ConstructionItem) {
      const delCis = await models.ConstructionItem.destroy({
        where:
          keptLineItemIds.length > 0
            ? { lineItemId: { [Op.notIn]: keptLineItemIds } }
            : {}
      }).catch(() => 0);
      summary.constructionItemsDeleted = Number(delCis) || 0;
    }

    // 4b. Delete non-FACE LineItems
    if (models.LineItem) {
      const delLis = await models.LineItem.destroy({
        where:
          keptReqIds.length > 0
            ? { requirementId: { [Op.notIn]: keptReqIds } }
            : {}
      }).catch(() => 0);
      summary.lineItemsDeleted = Number(delLis) || 0;
    }

    // 4c. Delete non-FACE Requirements
    if (models.Requirement) {
      const allReqs = (await models.Requirement.findAll({
        attributes: ["id"],
        raw: true
      }).catch(() => [])) as any[];
      const nonFaceReqIds = allReqs
        .map((r: any) => String(r.id))
        .filter((id) => !keptReqIdSet.has(id));
      if (nonFaceReqIds.length > 0) {
        const delReqs = await models.Requirement.destroy({
          where: { id: { [Op.in]: nonFaceReqIds } }
        }).catch(() => 0);
        summary.requirementsDeleted = Number(delReqs) || 0;
      }
    }

    // 4d. Delete unreferenced non-FACE PriceBookEntries; soft-archive only FK-referenced legacy rows
    const referencedPbeIds = await collectReferencedPriceBookIds(models);
    const allPbes = (await models.PriceBookEntry.findAll()) as any[];
    for (const row of allPbes) {
      const sku = String(row.sku || "").trim().toUpperCase();
      if (/^LI-\d+/i.test(sku)) continue;

      if (!referencedPbeIds.has(String(row.id))) {
        await row.destroy().catch(() => {});
        summary.priceBookDeleted++;
      } else {
        const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
          isActive: false,
          showOnStorefront: false
        });
        await row.update({ segmentPricing: nextSegment }).catch(() => {});
        summary.priceBookArchived++;
      }
    }

    if (models.WorkspaceSetting) {
      const payload = JSON.stringify({
        version: 1,
        appliedAt: new Date().toISOString(),
        requirementsDeleted: summary.requirementsDeleted,
        lineItemsDeleted: summary.lineItemsDeleted,
        constructionItemsDeleted: summary.constructionItemsDeleted,
        priceBookDeleted: summary.priceBookDeleted,
        priceBookArchived: summary.priceBookArchived
      });
      const existingMarker = (await models.WorkspaceSetting.findOne({
        where: { key: STOREFRONT_FACE_PURGE_KEY }
      }).catch(() => null)) as any;

      if (existingMarker) {
        await existingMarker.update({ value: payload });
      } else {
        await models.WorkspaceSetting.create({
          id: crypto.randomUUID(),
          key: STOREFRONT_FACE_PURGE_KEY,
          value: payload,
          description:
            "Tracks one-time cleanup of unneeded Construction/SaaS Master Data while preserving historical FKs"
        });
      }
    }

    summary.purgeApplied = true;
  }

  // 5. Ensure FACE items stay visible on storefront initially (respecting admin overrides afterwards)
  let alreadyCurated = false;
  if (models.WorkspaceSetting && !options?.forceCuration) {
    const marker = (await models.WorkspaceSetting.findOne({
      where: { key: STOREFRONT_FACE_CURATION_KEY }
    }).catch(() => null)) as any;
    alreadyCurated = Boolean(marker?.value);
  }

  if (!alreadyCurated) {
    const allRows = (await models.PriceBookEntry.findAll()) as any[];
    for (const row of allRows) {
      const sku = String(row.sku || "").trim().toUpperCase();
      const isFaceService = /^LI-\d+/i.test(sku);
      const currentMeta = extractPriceBookStorefrontMeta(row);

      if (isFaceService) {
        const isAddonHidden = STOREFRONT_HIDDEN_ADDON_SKUS.has(sku);
        const desiredShow = !isAddonHidden;
        if (currentMeta.showOnStorefront !== desiredShow || !currentMeta.isActive) {
          const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
            isActive: true,
            showOnStorefront: desiredShow
          });
          await row.update({ segmentPricing: nextSegment });
        }
        if (desiredShow) summary.shownFaceCount++;
        else summary.hiddenNonFaceCount++;
      } else {
        if (currentMeta.showOnStorefront) {
          const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
            showOnStorefront: false
          });
          await row.update({ segmentPricing: nextSegment });
        }
        summary.hiddenNonFaceCount++;
      }
    }

    if (models.WorkspaceSetting) {
      const payload = JSON.stringify({
        version: 1,
        appliedAt: new Date().toISOString(),
        shownFaceCount: summary.shownFaceCount,
        hiddenNonFaceCount: summary.hiddenNonFaceCount
      });
      const existingMarker = (await models.WorkspaceSetting.findOne({
        where: { key: STOREFRONT_FACE_CURATION_KEY }
      }).catch(() => null)) as any;

      if (existingMarker) {
        await existingMarker.update({ value: payload });
      } else {
        await models.WorkspaceSetting.create({
          id: crypto.randomUUID(),
          key: STOREFRONT_FACE_CURATION_KEY,
          value: payload,
          description:
            "Tracks one-time FACE storefront catalog curation so public /catalog focuses on FACE services"
        });
      }
    }

    summary.curatedApplied = true;
  }

  // 6. One-time hide of low-value standalone packaging add-ons (e.g. LI-024) from public /catalog
  let alreadyAddonCleaned = false;
  if (models.WorkspaceSetting && !options?.forceCuration) {
    const addonMarker = (await models.WorkspaceSetting.findOne({
      where: { key: STOREFRONT_FACE_ADDON_CLEANUP_KEY }
    }).catch(() => null)) as any;
    alreadyAddonCleaned = Boolean(addonMarker?.value);
  }
  if (!alreadyAddonCleaned) {
    for (const addonSku of STOREFRONT_HIDDEN_ADDON_SKUS) {
      const addonRow = (await models.PriceBookEntry.findOne({
        where: { sku: addonSku }
      }).catch(() => null)) as any;
      if (addonRow) {
        const nextSegment = mergePriceBookStorefrontMeta(addonRow.segmentPricing, {
          isActive: true,
          showOnStorefront: false
        });
        await addonRow.update({ segmentPricing: nextSegment }).catch(() => {});
      }
    }
    if (models.WorkspaceSetting) {
      const existingAddonMarker = (await models.WorkspaceSetting.findOne({
        where: { key: STOREFRONT_FACE_ADDON_CLEANUP_KEY }
      }).catch(() => null)) as any;
      const addonPayload = JSON.stringify({
        version: 1,
        appliedAt: new Date().toISOString(),
        hiddenAddons: Array.from(STOREFRONT_HIDDEN_ADDON_SKUS)
      });
      if (existingAddonMarker) {
        await existingAddonMarker.update({ value: addonPayload });
      } else {
        await models.WorkspaceSetting.create({
          id: crypto.randomUUID(),
          key: STOREFRONT_FACE_ADDON_CLEANUP_KEY,
          value: addonPayload,
          description: "Tracks one-time hiding of standalone add-on fees (LI-024) from /catalog"
        });
      }
    }
  }

  return summary;
}
