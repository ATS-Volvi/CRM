import { Request, Response } from "express";
import { sequelize } from "@nexus-crm/database";
import { Op } from "sequelize";
import crypto from "crypto";
import {
  extractPriceBookStorefrontMeta,
  mergePriceBookStorefrontMeta,
  parsePriceBookSegmentPricing
} from "../utils/priceBookMeta";
import {
  getStorefrontCategoryImages,
  resolveStorefrontFallbackImage
} from "../services/campaignMessageService";

// Roles that can see internal cost and margin
const COST_VISIBLE_ROLES = ["team_lead", "sales_manager", "sales_director", "admin", "management"];

function stripCostFields(item: any, userRole: string) {
  if (!COST_VISIBLE_ROLES.includes(userRole)) {
    delete item.internalCost;
    delete item.targetMarginPct;
  }
  return item;
}

function computeMargin(item: any) {
  const cost = parseFloat(item.internalCost) || 0;
  const price = parseFloat(item.unitPrice) || 0;
  if (cost > 0 && price > 0) {
    item.currentMarginPct = parseFloat((((price - cost) / price) * 100).toFixed(2));
  } else {
    item.currentMarginPct = null;
  }
  return item;
}

// ──────────────────────────────────────────────────────────────
// GET /api/v1/price-book
// ──────────────────────────────────────────────────────────────
export const getPriceBookEntries = async (req: Request, res: Response) => {
  try {
    const { category, uom, isActive, search, storefront, includeArchived } = req.query;
    const userRole: string = (req as any).user?.role || "sales_rep";
    const where: any = {};

    if (category && category !== "All Categories" && category !== "all") {
      where.category = category;
    }
    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { sku: { [Op.like]: `%${search}%` } },
        { category: { [Op.like]: `%${search}%` } },
        { description: { [Op.like]: `%${search}%` } },
      ];
    }

    const [items, categoryImages] = await Promise.all([
      sequelize.models.PriceBookEntry.findAll({
        where,
        order: [["category", "ASC"], ["name", "ASC"]],
      }),
      getStorefrontCategoryImages(),
    ]);

    const mapped = items.map((i: any) => {
      const json = i.toJSON();
      const meta = extractPriceBookStorefrontMeta(json);
      const seg = parsePriceBookSegmentPricing(json.segmentPricing);
      json.imageUrl = meta.imageUrl;
      json.resolvedImageUrl = meta.imageUrl || resolveStorefrontFallbackImage(json, categoryImages);
      json.showOnStorefront = meta.showOnStorefront;
      json.isActive = meta.isActive;
      json.variantGroup = meta.variantGroup;
      json.variantLabel = meta.variantLabel;
      if (!json.uom && seg.uom) json.uom = seg.uom;
      computeMargin(json);
      stripCostFields(json, userRole);
      return json;
    });

    const result = mapped.filter((json: any) => {
      if (isActive === "false") {
        if (json.isActive !== false) return false;
      } else if (includeArchived !== "true") {
        if (json.isActive === false) return false;
      }
      if (uom && uom !== "all" && String(json.uom || "").toLowerCase() !== String(uom).toLowerCase()) {
        return false;
      }
      if (storefront === "true" && !json.showOnStorefront) return false;
      return true;
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// GET /api/v1/price-book/categories — distinct category list
// ──────────────────────────────────────────────────────────────
export const getCatalogCategories = async (req: Request, res: Response) => {
  try {
    const rows = (await sequelize.models.PriceBookEntry.findAll({
      attributes: ["category", "segmentPricing"],
      raw: true,
    })) as any[];
    const catSet = new Set<string>();
    for (const r of rows) {
      if (extractPriceBookStorefrontMeta(r).isActive === false) continue;
      if (r.category) catSet.add(String(r.category));
    }
    res.json(Array.from(catSet).sort());
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// GET /api/v1/price-book/uoms — distinct UOM list
// ──────────────────────────────────────────────────────────────
export const getCatalogUoms = async (req: Request, res: Response) => {
  try {
    const rows = (await sequelize.models.PriceBookEntry.findAll({ raw: true })) as any[];
    const uomSet = new Set<string>();
    for (const r of rows) {
      if (extractPriceBookStorefrontMeta(r).isActive === false) continue;
      const seg = parsePriceBookSegmentPricing(r.segmentPricing);
      const u = r.uom || seg.uom;
      if (u) uomSet.add(String(u));
    }
    res.json(Array.from(uomSet).sort());
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// POST /api/v1/price-book
// ──────────────────────────────────────────────────────────────
export const createPriceBookEntry = async (req: Request, res: Response) => {
  try {
    const userRole: string = (req as any).user?.role || "sales_rep";
    const userId: string = (req as any).user?.id;

    const {
      sku, name, category, description, uom,
      internalCost, unitPrice, msrp, minSellingPrice, targetMarginPct, tax,
      minPrice, floor_price, maxPrice, segmentPricing, startDate, endDate, isActive,
      imageUrl, showOnStorefront, variantGroup, variantLabel
    } = req.body;

    // Only cost-visible roles can set internalCost / targetMarginPct
    const costFields = COST_VISIBLE_ROLES.includes(userRole)
      ? {
          internalCost: internalCost != null ? parseFloat(internalCost) : null,
          targetMarginPct: targetMarginPct != null ? parseFloat(targetMarginPct) : null,
        }
      : {};

    const serializedSegmentPricing = mergePriceBookStorefrontMeta(segmentPricing, {
      imageUrl: imageUrl !== undefined ? imageUrl : undefined,
      showOnStorefront: showOnStorefront !== undefined ? Boolean(showOnStorefront) : true,
      variantGroup: variantGroup !== undefined ? variantGroup : undefined,
      variantLabel: variantLabel !== undefined ? variantLabel : undefined,
    });

    const resolvedUnitPrice = unitPrice ?? msrp;
    const resolvedMinPrice = minPrice ?? floor_price;

    const entry = await sequelize.models.PriceBookEntry.create({
      id: crypto.randomUUID(),
      sku: sku || `SKU-${Date.now()}`,
      name,
      category: category || null,
      description: description || null,
      uom: uom || "nos",
      unitPrice: parseFloat(resolvedUnitPrice) || 0,
      minSellingPrice: minSellingPrice != null ? parseFloat(minSellingPrice) : null,
      tax: tax != null ? parseFloat(tax) : 0,
      minPrice: resolvedMinPrice != null && resolvedMinPrice !== "" ? parseFloat(resolvedMinPrice) : null,
      maxPrice: maxPrice != null && maxPrice !== "" ? parseFloat(maxPrice) : null,
      segmentPricing: serializedSegmentPricing,
      startDate: startDate || null,
      endDate: endDate || null,
      isActive: isActive !== false,
      updatedById: userId || null,
      ...costFields,
    });

    const json = (entry as any).toJSON();
    const meta = extractPriceBookStorefrontMeta(json);
    json.imageUrl = meta.imageUrl;
    json.showOnStorefront = meta.showOnStorefront;
    json.variantGroup = meta.variantGroup;
    json.variantLabel = meta.variantLabel;
    computeMargin(json);
    stripCostFields(json, userRole);
    res.status(201).json(json);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// PUT /api/v1/price-book/:id
// ──────────────────────────────────────────────────────────────
export const updatePriceBookEntry = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const userRole: string = (req as any).user?.role || "sales_rep";
    const userId: string = (req as any).user?.id;

    const entry = await sequelize.models.PriceBookEntry.findByPk(String(id));
    if (!entry) return res.status(404).json({ error: "Item not found" });

    const updateData: any = { ...req.body, updatedById: userId };
    const { imageUrl, showOnStorefront, variantGroup, variantLabel } = updateData;
    delete updateData.imageUrl;
    delete updateData.showOnStorefront;
    delete updateData.variantGroup;
    delete updateData.variantLabel;
    delete updateData.currentMarginPct;
    delete updateData.listPrice;
    delete updateData.itemCode;

    if (updateData.unitPrice == null && updateData.msrp != null && updateData.msrp !== "") {
      updateData.unitPrice = updateData.msrp;
    }
    if (updateData.minPrice == null && updateData.floor_price != null && updateData.floor_price !== "") {
      updateData.minPrice = updateData.floor_price;
    }
    delete updateData.msrp;
    delete updateData.floor_price;

    if (
      imageUrl !== undefined ||
      showOnStorefront !== undefined ||
      updateData.isActive !== undefined ||
      variantGroup !== undefined ||
      variantLabel !== undefined
    ) {
      updateData.segmentPricing = mergePriceBookStorefrontMeta(
        updateData.segmentPricing !== undefined ? updateData.segmentPricing : (entry as any).segmentPricing,
        {
          imageUrl: imageUrl !== undefined ? imageUrl : undefined,
          showOnStorefront: showOnStorefront !== undefined ? Boolean(showOnStorefront) : undefined,
          isActive: updateData.isActive !== undefined ? Boolean(updateData.isActive) : undefined,
          variantGroup: variantGroup !== undefined ? variantGroup : undefined,
          variantLabel: variantLabel !== undefined ? variantLabel : undefined,
        }
      );
    }

    // Strip cost fields if not permitted
    if (!COST_VISIBLE_ROLES.includes(userRole)) {
      delete updateData.internalCost;
      delete updateData.targetMarginPct;
    }

    // Sanitize numeric fields
    if (updateData.unitPrice != null) updateData.unitPrice = parseFloat(updateData.unitPrice);
    if (updateData.minPrice != null && updateData.minPrice !== "") updateData.minPrice = parseFloat(updateData.minPrice);
    if (updateData.internalCost != null) updateData.internalCost = parseFloat(updateData.internalCost);
    if (updateData.minSellingPrice != null) updateData.minSellingPrice = parseFloat(updateData.minSellingPrice);
    if (updateData.targetMarginPct != null) updateData.targetMarginPct = parseFloat(updateData.targetMarginPct);
    if (updateData.tax != null) updateData.tax = parseFloat(updateData.tax);

    await entry.update(updateData);
    const json = (entry as any).toJSON();
    const meta = extractPriceBookStorefrontMeta(json);
    json.imageUrl = meta.imageUrl;
    json.showOnStorefront = meta.showOnStorefront;
    json.variantGroup = meta.variantGroup;
    json.variantLabel = meta.variantLabel;
    computeMargin(json);
    stripCostFields(json, userRole);
    res.json(json);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// DELETE /api/v1/price-book/:id  (soft delete if used in quotes)
// ──────────────────────────────────────────────────────────────
export const deletePriceBookEntry = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    // Check if used in any QuoteLineItem or InvoiceLineItem
    const quoteUsageCount = await sequelize.models.QuoteLineItem.count({
      where: {
        [Op.or]: [{ catalogItemId: String(id) }, { productId: String(id) }],
      },
    });
    const invoiceUsageCount = sequelize.models.InvoiceLineItem
      ? await sequelize.models.InvoiceLineItem.count({
          where: { productId: String(id) },
        }).catch(() => 0)
      : 0;
    const usageCount = quoteUsageCount + invoiceUsageCount;

    const entry = await sequelize.models.PriceBookEntry.findByPk(String(id));
    if (!entry) return res.status(404).json({ error: "Item not found" });

    if (usageCount > 0) {
      // Soft delete — deactivate safely so existing quotes/invoices keep intact references
      const nextSegment = mergePriceBookStorefrontMeta((entry as any).segmentPricing, {
        isActive: false,
        showOnStorefront: false,
      });
      await entry.update({ segmentPricing: nextSegment });
      return res.json({ message: "Item deactivated (used in existing quotes/invoices). Not permanently deleted.", softDeleted: true });
    }

    await entry.destroy();
    res.status(204).send();
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// POST /api/v1/price-book/import-preview
// ──────────────────────────────────────────────────────────────
export const importPriceBookEntriesPreview = async (req: Request, res: Response) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: "An array of items is required under the 'items' key." });
    }

    const previewItems = [];
    for (const item of items) {
      const { sku, name, category, unitPrice, internalCost, minSellingPrice, uom } = item;
      const errors: string[] = [];

      if (!name) errors.push("Item name is required.");
      if (unitPrice === undefined || isNaN(Number(unitPrice))) errors.push("Valid unit price is required.");

      const numCost = internalCost != null ? Number(internalCost) : null;
      const numPrice = Number(unitPrice || 0);
      const numMin = minSellingPrice != null ? Number(minSellingPrice) : null;

      if (numMin !== null && numPrice < numMin) {
        errors.push(`Selling price (${numPrice}) is below minimum allowed price (${numMin}).`);
      }
      if (numCost !== null && numPrice < numCost) {
        errors.push(`Warning: Selling price (${numPrice}) is below internal cost (${numCost}).`);
      }

      const existing = sku ? await sequelize.models.PriceBookEntry.findOne({ where: { sku } }) : null;
      const action = existing ? "Update" : "Create";

      previewItems.push({ ...item, action, errors, isValid: errors.length === 0 });
    }

    const importCount = previewItems.filter(i => i.action === "Create").length;
    const updateCount = previewItems.filter(i => i.action === "Update").length;
    const errorCount = previewItems.filter(i => !i.isValid).length;

    res.json({
      items: previewItems,
      isValid: errorCount === 0,
      summary: { imported: importCount, updated: updateCount, skipped: 0, errors: errorCount }
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// POST /api/v1/price-book/import
// ──────────────────────────────────────────────────────────────
export const importPriceBookEntries = async (req: Request, res: Response) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: "An array of items is required under the 'items' key." });
    }

    const userRole: string = (req as any).user?.role || "sales_rep";
    const userId: string = (req as any).user?.id;
    let importedCount = 0;
    let updatedCount = 0;
    const errors: string[] = [];

    for (const item of items) {
      try {
        const { sku, name, category, description, uom, unitPrice, internalCost, minSellingPrice, targetMarginPct, tax } = item;
        const generatedSku = sku || `SKU-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

        const costData = COST_VISIBLE_ROLES.includes(userRole)
          ? {
              internalCost: internalCost != null ? parseFloat(String(internalCost)) : null,
              targetMarginPct: targetMarginPct != null ? parseFloat(String(targetMarginPct)) : null,
            }
          : {};

        const existing = await sequelize.models.PriceBookEntry.findOne({ where: { sku: generatedSku } });

        if (existing) {
          await existing.update({
            name: name || (existing as any).name,
            category: category || (existing as any).category,
            description: description || (existing as any).description,
            uom: uom || (existing as any).uom,
            unitPrice: unitPrice != null ? parseFloat(String(unitPrice)) : (existing as any).unitPrice,
            minSellingPrice: minSellingPrice != null ? parseFloat(String(minSellingPrice)) : (existing as any).minSellingPrice,
            tax: tax != null ? parseFloat(String(tax)) : (existing as any).tax,
            updatedById: userId,
            ...costData,
          });
          updatedCount++;
        } else {
          await sequelize.models.PriceBookEntry.create({
            id: crypto.randomUUID(),
            sku: generatedSku,
            name: name || "Unnamed Item",
            category: category || null,
            description: description || null,
            uom: uom || "nos",
            unitPrice: unitPrice != null ? parseFloat(String(unitPrice)) : 0,
            minSellingPrice: minSellingPrice != null ? parseFloat(String(minSellingPrice)) : null,
            tax: tax != null ? parseFloat(String(tax)) : 0,
            isActive: true,
            updatedById: userId,
            ...costData,
          });
          importedCount++;
        }
      } catch (err: any) {
        errors.push(`Row error: ${err.message}`);
      }
    }

    res.json({
      message: "Import complete.",
      summary: { imported: importedCount, updated: updatedCount, skipped: 0, errors: errors.length },
      errors,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// GET /api/v1/price-book/:id/suggest  (win-rate price suggestion)
// ──────────────────────────────────────────────────────────────
export const getPriceSuggestion = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { getPriceWinRateSuggestion } = require("../services/pricingEngine");
    const suggestion = await getPriceWinRateSuggestion(id);
    res.json(suggestion);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

// ──────────────────────────────────────────────────────────────
// POST /api/v1/price-book/storefront-visibility
// ──────────────────────────────────────────────────────────────
export const updateStorefrontVisibility = async (req: Request, res: Response) => {
  try {
    const { mode, productId, category, visibleCategories, showOnStorefront } = req.body || {};

    if (mode === "item" && productId) {
      const entry = (await sequelize.models.PriceBookEntry.findByPk(String(productId))) as any;
      if (!entry) return res.status(404).json({ error: "Item not found" });
      const nextSegment = mergePriceBookStorefrontMeta(entry.segmentPricing, {
        showOnStorefront: Boolean(showOnStorefront),
      });
      await entry.update({ segmentPricing: nextSegment });
      return res.json({ updated: 1, showOnStorefront: Boolean(showOnStorefront) });
    }

    if (mode === "category" && category) {
      const rows = (await sequelize.models.PriceBookEntry.findAll({
        where: { category: String(category) },
      })) as any[];
      let updated = 0;
      for (const row of rows) {
        const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
          showOnStorefront: Boolean(showOnStorefront),
        });
        await row.update({ segmentPricing: nextSegment });
        updated++;
      }
      return res.json({ updated, category, showOnStorefront: Boolean(showOnStorefront) });
    }

    if (mode === "bulk_categories" && Array.isArray(visibleCategories)) {
      const allowedSet = new Set(visibleCategories.map((c: any) => String(c || "").trim()));
      const rows = (await sequelize.models.PriceBookEntry.findAll()) as any[];
      let updated = 0;
      for (const row of rows) {
        const isVisible = allowedSet.has(String(row.category || "").trim());
        const nextSegment = mergePriceBookStorefrontMeta(row.segmentPricing, {
          showOnStorefront: isVisible,
        });
        await row.update({ segmentPricing: nextSegment });
        updated++;
      }
      return res.json({ updated, visibleCount: allowedSet.size });
    }

    return res.status(400).json({ error: "Invalid storefront visibility update payload" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
