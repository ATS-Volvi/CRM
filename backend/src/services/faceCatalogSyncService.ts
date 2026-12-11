import crypto from "crypto";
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

export interface FaceCatalogSyncSummary {
  requirementsCreated: number;
  lineItemsCreated: number;
  priceBookCreated: number;
  priceBookNamesFixed: number;
  curatedApplied: boolean;
  hiddenNonFaceCount: number;
  shownFaceCount: number;
}

/**
 * Ensures all 11 FACE Industrial Service divisions (Requirements), 51 LineItems,
 * and 51 PriceBookEntries (LI-001..LI-051) exist in the active database (SQLite or PostgreSQL),
 * and runs one-time storefront curation so public /catalog and campaign storefronts display
 * FACE Industrial Services cleanly instead of legacy NEX-* SaaS demos or internal construction BOMs.
 */
export async function ensureFaceStorefrontCatalogSynced(options?: {
  forceCuration?: boolean;
}): Promise<FaceCatalogSyncSummary> {
  const models: any = sequelize.models || {};
  const summary: FaceCatalogSyncSummary = {
    requirementsCreated: 0,
    lineItemsCreated: 0,
    priceBookCreated: 0,
    priceBookNamesFixed: 0,
    curatedApplied: false,
    hiddenNonFaceCount: 0,
    shownFaceCount: 0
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
      // Upgrade previously truncated/redundant "SubCat - Desc.slice(0,70)" names to full readable titles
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

  // 4. One-time storefront curation so public /catalog displays only FACE Industrial Services
  // (admin toggles in Price Book -> Storefront Categories are respected after initial curation)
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
      const desiredShow = isFaceService;
      const currentMeta = extractPriceBookStorefrontMeta(row);

      if (currentMeta.showOnStorefront !== desiredShow) {
        const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
          showOnStorefront: desiredShow
        });
        await row.update({ segmentPricing: nextSegment });
      }

      if (isFaceService) {
        summary.shownFaceCount++;
      } else {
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

  return summary;
}
