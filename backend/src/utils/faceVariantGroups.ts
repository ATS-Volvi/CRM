export interface FaceVariantDefault {
  variantGroup: string;
  variantLabel: string;
}

/**
 * Default product-family groupings for canonical FACE PriceBook SKUs (LI-001..LI-051).
 * Applied whenever an entry has no explicit `_variantGroup` / `_variantLabel` override stored
 * in `segmentPricing`, so existing catalogs work out of the box while allowing Master Data overrides.
 */
export const FACE_VARIANT_DEFAULTS_BY_SKU: Record<string, FaceVariantDefault> = {
  // Portable Cabins - Sale & Modification
  "LI-001": { variantGroup: "Portable Cabin Units (Sale)", variantLabel: "Office Cabin (per SQM)" },
  "LI-002": { variantGroup: "Portable Cabin Units (Sale)", variantLabel: "Special Purpose / Electrical Unit" },
  "LI-003": { variantGroup: "Cabin Fit-Out & HVAC Add-Ons", variantLabel: "Door Relocation & Gypsum Works" },
  "LI-004": { variantGroup: "Cabin Fit-Out & HVAC Add-Ons", variantLabel: "Split AC 1.5 Ton + Installation" },

  // Portable Toilets - Rental & Service
  "LI-006": { variantGroup: "4 Feet Portable Toilet Services", variantLabel: "Monthly Rental" },
  "LI-007": { variantGroup: "4 Feet Portable Toilet Services", variantLabel: "Septic Sewage Removal" },
  "LI-008": { variantGroup: "4 Feet Portable Toilet Services", variantLabel: "300 L Water Tank Supply" },

  // Camp Accommodation & Catering
  "LI-016": { variantGroup: "Camp Accommodation Plans", variantLabel: "6x1 Labor · 3 Meals (Fri)" },
  "LI-017": { variantGroup: "Camp Accommodation Plans", variantLabel: "6x1 Labor · 2 Meals (Sat–Thu)" },
  "LI-018": { variantGroup: "Camp Accommodation Plans", variantLabel: "4x1 Labor · 3 Meals (Fri)" },
  "LI-019": { variantGroup: "Camp Accommodation Plans", variantLabel: "4x1 Labor · 2 Meals (Sat–Thu)" },
  "LI-020": { variantGroup: "Camp Accommodation Plans", variantLabel: "2x1 Junior · 3 Meals (Fri)" },
  "LI-021": { variantGroup: "Camp Accommodation Plans", variantLabel: "2x1 Junior · 2 Meals (Sat–Thu)" },
  "LI-022": { variantGroup: "Camp Accommodation Plans", variantLabel: "1x1 Junior Room (Per Room/Day)" },
  "LI-023": { variantGroup: "Camp Accommodation Plans", variantLabel: "1x1 Senior Room (Per PAX/Day)" },

  // Waste Management - General (Non-Hazardous)
  "LI-025": { variantGroup: "10 Yard Skip Bucket (General Waste)", variantLabel: "Monthly Bucket Rent" },
  "LI-026": { variantGroup: "10 Yard Skip Bucket (General Waste)", variantLabel: "Waste Removal" },
  "LI-027": { variantGroup: "10 Yard Skip Bucket (General Waste)", variantLabel: "Transport & Disposal" },
  "LI-028": { variantGroup: "20 Yard Hook Loader (General Waste)", variantLabel: "Monthly Container Rent" },
  "LI-029": { variantGroup: "20 Yard Hook Loader (General Waste)", variantLabel: "Transport & Disposal" },
  "LI-030": { variantGroup: "16 Yard Hook Loader (Construction & General)", variantLabel: "Monthly Container Rent" },
  "LI-031": { variantGroup: "16 Yard Hook Loader (Construction & General)", variantLabel: "Construction Waste Removal" },
  "LI-032": { variantGroup: "16 Yard Hook Loader (Construction & General)", variantLabel: "General Waste Removal" },

  // Waste Management - Hazardous
  "LI-033": { variantGroup: "10 Yard Skip Bucket (Hazardous Class)", variantLabel: "Monthly Bucket Rent (Haz.)" },
  "LI-034": { variantGroup: "10 Yard Skip Bucket (Hazardous Class)", variantLabel: "MWAN Licensed Transport" },
  "LI-035": { variantGroup: "20 Yard Hook Loader (Hazardous Class)", variantLabel: "Monthly Container Rent (Haz.)" },
  "LI-036": { variantGroup: "20 Yard Hook Loader (Hazardous Class)", variantLabel: "MWAN Licensed Transport" },
  "LI-037": { variantGroup: "Hazardous Waste Treatment & Disposal (MWAN)", variantLabel: "Chemical & Maintenance Cans" },
  "LI-038": { variantGroup: "Hazardous Waste Treatment & Disposal (MWAN)", variantLabel: "HVAC Filters" },
  "LI-039": { variantGroup: "Hazardous Waste Treatment & Disposal (MWAN)", variantLabel: "Empty Paint Cans" },
  "LI-040": { variantGroup: "Hazardous Waste Treatment & Disposal (MWAN)", variantLabel: "E-Waste" },

  // Sewage & Vacuum Tanker Services
  "LI-041": { variantGroup: "Vacuum Tanker & Sewage Services", variantLabel: "30,000 L Septic Removal" },
  "LI-042": { variantGroup: "Vacuum Tanker & Sewage Services", variantLabel: "26,000 L Transport & Disposal (/M3)" },
  "LI-043": { variantGroup: "Vacuum Tanker & Sewage Services", variantLabel: "20,000 L Daily Rental (24-hr)" },

  // Water Supply
  "LI-044": { variantGroup: "Potable & Sweet Water Supply", variantLabel: "Potable Water · 26 M3 / Trip" },
  "LI-045": { variantGroup: "Potable & Sweet Water Supply", variantLabel: "Potable Water · 20,000 L / Trip" },
  "LI-046": { variantGroup: "Potable & Sweet Water Supply", variantLabel: "Potable Water · 12 M3 / Trip" },
  "LI-047": { variantGroup: "Potable & Sweet Water Supply", variantLabel: "Sweet Water · Per M3 (26,000 L)" },

  // Transportation & Mobilization
  "LI-049": { variantGroup: "Portable Toilet Mobilization & De-Mob", variantLabel: "Mobilization to Site" },
  "LI-050": { variantGroup: "Portable Toilet Mobilization & De-Mob", variantLabel: "De-Mobilization from Site" },
};

export const getDefaultFaceVariantMeta = (sku?: string | null): FaceVariantDefault | null => {
  const normalized = String(sku || "").trim().toUpperCase();
  if (!normalized) return null;
  return FACE_VARIANT_DEFAULTS_BY_SKU[normalized] || null;
};
