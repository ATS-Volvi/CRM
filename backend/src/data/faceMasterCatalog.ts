// Auto-extracted canonical FACE Industrial Master Data (11 divisions, 51 LI-* services)
// Keeps Requirements, LineItems, and PriceBookEntries in sync across local & cloud deployments.

export interface FaceRequirementSeed {
  name: string;
  category: string;
  description: string;
  isActive: boolean;
}

export interface FaceLineItemSeed {
  requirementName: string;
  name: string;
  unit: string;
  description: string;
  defaultQuantity: number;
  price: number;
  unitCost: number;
}

export interface FacePriceBookSeed {
  sku: string;
  name: string;
  legacyTruncatedName: string;
  description: string;
  unitPrice: number;
  category: string;
  minPrice: number | null;
  maxPrice: number | null;
  segmentPricing: Record<string, any>;
}

export const FACE_REQUIREMENTS: FaceRequirementSeed[] = [
  {
    "name": "Camp Accommodation & Catering",
    "category": "FACEC / FTC",
    "description": "Camp rooms by category with meals (Jafurah camp) and add-ons (Typical billing: Per PAX per day. Legal entity: FACEC / FTC)",
    "isActive": true
  },
  {
    "name": "Equipment & Vehicle Rental",
    "category": "FACEC / FFHAT",
    "description": "Heavy equipment and trucks on monthly rent with operator/driver; pumps on lump-sum rental (Typical billing: Monthly / lump sum. Legal entity: FACEC / FFHAT)",
    "isActive": true
  },
  {
    "name": "Fabrication & Industrial Works",
    "category": "FACEC",
    "description": "Steel cutting, washer welding and similar yard fabrication (Typical billing: Per ton. Legal entity: FACEC)",
    "isActive": true
  },
  {
    "name": "Portable Cabins - Sale & Modification",
    "category": "FACEC",
    "description": "Portable cabin / site-office sale, special-purpose cabins, cabin modification works and accessories (AC) (Typical billing: Per SQM / per unit. Legal entity: FACEC)",
    "isActive": true
  },
  {
    "name": "Portable Toilets - Rental & Service",
    "category": "FFHAT",
    "description": "4 ft portable toilet monthly rental plus sewage removal and water filling (Typical billing: Monthly rent + per service. Legal entity: FFHAT)",
    "isActive": true
  },
  {
    "name": "Portable Toilets - Sale",
    "category": "FACEC",
    "description": "Mobile / portable toilet units sold outright (Typical billing: Per unit. Legal entity: FACEC)",
    "isActive": true
  },
  {
    "name": "Sewage & Vacuum Tanker Services",
    "category": "FFHAT",
    "description": "Sewage removal from septic tanks and vacuum tanker rental (Typical billing: Per ton / m3 / shift. Legal entity: FFHAT)",
    "isActive": true
  },
  {
    "name": "Transportation & Mobilization",
    "category": "FACEC / FFHAT",
    "description": "Mobilization / de-mobilization of cabins and toilets, trailer haulage (Typical billing: Per trip / per hour. Legal entity: FACEC / FFHAT)",
    "isActive": true
  },
  {
    "name": "Waste Management - General (Non-Hazardous)",
    "category": "FFHAT",
    "description": "Skip / hook-loader bucket rent and removal of general and construction waste (Typical billing: Monthly rent + per trip. Legal entity: FFHAT)",
    "isActive": true
  },
  {
    "name": "Waste Management - Hazardous",
    "category": "FFHAT",
    "description": "Hazardous waste containers, MWAN-licensed transport, treatment and disposal (Typical billing: Per trip / ton / m3 / kg. Legal entity: FFHAT)",
    "isActive": true
  },
  {
    "name": "Water Supply",
    "category": "FFHAT",
    "description": "Potable / sweet water supply by tanker (Typical billing: Per trip / per m3. Legal entity: FFHAT)",
    "isActive": true
  }
];

export const FACE_LINE_ITEMS: FaceLineItemSeed[] = [
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "10 Ton Boom Truck with TUV Operator - Monthly Rent",
    "unit": "month",
    "description": "Code: 3429-EQUIPR | Sub-cat: Earthmoving & Lifting - Monthly Rent with Operator | Billing: Monthly Rent | Min: Min 260 hrs/month, day shift",
    "defaultQuantity": 1,
    "price": 18000,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "10 Yard Skip Bucket - Monthly Rent (General Waste)",
    "unit": "ea",
    "description": "Code: 102-SBR | Sub-cat: Skip Bucket (10 Yard) | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 100,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "10 Yard Skip Bucket - Monthly Rent (Hazardous Class)",
    "unit": "ea",
    "description": "Code: 102-SBR | Sub-cat: Hazardous - Container Rent & Transport | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 100,
    "unitCost": 0
  },
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "16 M3 Dump Truck with Driver - Monthly Rent",
    "unit": "month",
    "description": "Code: 3429-EQUIPR | Sub-cat: Trucks - Monthly Rent with Driver | Billing: Monthly Rent | Min: Min 260 hrs/month, day shift",
    "defaultQuantity": 1,
    "price": 13000,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "16 Yard Hook Loader Bucket - Monthly Rent (Construction & General Waste)",
    "unit": "ea",
    "description": "Code: 3404-HKR | Sub-cat: Hook Loader Bucket (16 / 20 Yard) | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 0,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "20 Yard Hook Loader Bucket - Monthly Rent (General Waste)",
    "unit": "ea",
    "description": "Code: 302-HLR | Sub-cat: Hook Loader Bucket (16 / 20 Yard) | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 200,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "20 Yard Hook Loader Bucket - Monthly Rent (Hazardous Class)",
    "unit": "ea",
    "description": "Code: 3404-HKR | Sub-cat: Hazardous - Container Rent & Transport | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 0,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Toilets - Rental & Service",
    "name": "4 Feet Portable Toilet - Monthly Rent",
    "unit": "ea",
    "description": "Code: 2302-4FTR | Sub-cat: 4 Feet Toilet - Monthly Rental | Billing: Monthly Rent ",
    "defaultQuantity": 1,
    "price": 500,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Cabins - Sale & Modification",
    "name": "Cabin Modification - Door Relocation & Gypsum Board Works",
    "unit": "ea",
    "description": "Code: 3401-POCBN-SL | Sub-cat: Cabin Modification & Repair Works | Billing: Per Job ",
    "defaultQuantity": 1,
    "price": 1000,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 1x1 Room, Junior Category (per room per day)",
    "unit": "day",
    "description": "Code: 3416-FACEC | Sub-cat: Junior Category Rooms | Billing: Per Room / Day ",
    "defaultQuantity": 1,
    "price": 130,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 1x1 Room, Senior Category",
    "unit": "pax",
    "description": "Code: 3416-FACEC | Sub-cat: Senior Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 126,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 2x1 Room, Junior Category, 2 meals (Saturday-Thursday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Junior Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 68,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 2x1 Room, Junior Category, 3 meals (Friday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Junior Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 80,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 4x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Labor Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 44,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 4x1 Room, Labor Category, 3 meals (Friday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Labor Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 49,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 6x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Labor Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 30,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - 6x1 Room, Labor Category, 3 meals (Friday)",
    "unit": "pax/day",
    "description": "Code: 3416-FACEC | Sub-cat: Labor Category Rooms | Billing: Per PAX / Day ",
    "defaultQuantity": 1,
    "price": 37,
    "unitCost": 0
  },
  {
    "requirementName": "Camp Accommodation & Catering",
    "name": "Camp - Food Packaging Charge (per pack)",
    "unit": "each",
    "description": "Code: 3416-FACEC | Sub-cat: Camp Add-ons | Billing: Per Pack ",
    "defaultQuantity": 1,
    "price": 2,
    "unitCost": 0
  },
  {
    "requirementName": "Transportation & Mobilization",
    "name": "De-Mobilization of Portable Toilet from Site (per trip)",
    "unit": "trip",
    "description": "Code: 3401-TRANSP | Sub-cat: Mobilization / De-mobilization | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 1500,
    "unitCost": 0
  },
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "Diesel Centrifugal Pump 100 m3/hr with 100 m x 2 in Rubber Hoses, 10 bar - Lump Sum (2 weeks)",
    "unit": "ls",
    "description": "Code: (none printed) | Sub-cat: Pumps - Lump Sum Rental | Billing: Lump Sum (2 weeks) | Min: Lump sum covers 2 weeks",
    "defaultQuantity": 1,
    "price": 23000,
    "unitCost": 0
  },
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "Excavator with TUV Operator - Monthly Rent",
    "unit": "month",
    "description": "Code: 3429-EQUIPR | Sub-cat: Earthmoving & Lifting - Monthly Rent with Operator | Billing: Monthly Rent | Min: Min 260 hrs/month, day shift",
    "defaultQuantity": 1,
    "price": 16500,
    "unitCost": 0
  },
  {
    "requirementName": "Transportation & Mobilization",
    "name": "Flat Bed Trailer - Hourly (transport within site locations)",
    "unit": "hour",
    "description": "Code: (none printed) | Sub-cat: Haulage (Hourly) | Billing: Per Hour | Min: Min 8 trips per mobilization; request 2 days ahead",
    "defaultQuantity": 1,
    "price": 550,
    "unitCost": 0
  },
  {
    "requirementName": "Transportation & Mobilization",
    "name": "Mobilization of Portable Cabins to Site (per trip)",
    "unit": "trip",
    "description": "Code: 1401-MOB | Sub-cat: Mobilization / De-mobilization | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 5500,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Cabins - Sale & Modification",
    "name": "Portable Cabin - Special Purpose / Electrical Unit - Sale (per unit)",
    "unit": "ea",
    "description": "Code: 3401-POCBN-SL | Sub-cat: Cabin Sale - Special Purpose (Electrical Unit) | Billing: Per Unit ",
    "defaultQuantity": 1,
    "price": 25500,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Cabins - Sale & Modification",
    "name": "Portable Cabin Office - Sale (per SQM of built-up area)",
    "unit": "sqm",
    "description": "Code: 3401-POCBN-SL | Sub-cat: Cabin Sale - Office / Accommodation | Billing: Per SQM ",
    "defaultQuantity": 1,
    "price": 1250,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Toilets - Sale",
    "name": "Portable Mobile Toilet (1.2 x 1.8 x 3 m, on wheels, single occupancy) - Sale",
    "unit": "ea",
    "description": "Code: 607-4FSALE | Sub-cat: Mobile Toilet - Single Occupancy | Billing: Per Unit ",
    "defaultQuantity": 1,
    "price": 13500,
    "unitCost": 0
  },
  {
    "requirementName": "Water Supply",
    "name": "Potable Water Supply - 12 M3 per trip",
    "unit": "trip",
    "description": "Code: 1003-12PW | Sub-cat: Potable / Sweet Water Supply | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 300,
    "unitCost": 0
  },
  {
    "requirementName": "Water Supply",
    "name": "Potable Water Supply - 20,000 L per trip",
    "unit": "trip",
    "description": "Code: 1007- 20PW | Sub-cat: Potable / Sweet Water Supply | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 450,
    "unitCost": 0
  },
  {
    "requirementName": "Water Supply",
    "name": "Potable Water Supply - 26 M3 per trip (30 M3 tanker)",
    "unit": "trip",
    "description": "Code: 1004-30PW | Sub-cat: Potable / Sweet Water Supply | Billing: Per Trip | Min: Max 26 M3 per trip (road limit); 30 min discharge wait",
    "defaultQuantity": 1,
    "price": 550,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "Removal of Non-Hazardous (General) Waste from 16 Yard Hook Loader",
    "unit": "trip",
    "description": "Code: 3405-HKC | Sub-cat: Hook Loader Bucket (16 / 20 Yard) | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 620,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "Removal of Non-Hazardous Construction Waste from 16 Yard Hook Loader",
    "unit": "trip",
    "description": "Code: 3405-HKC | Sub-cat: Hook Loader Bucket (16 / 20 Yard) | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 600,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "Removal of Non-Hazardous Waste from 10 Yard Skip Bucket",
    "unit": "trip",
    "description": "Code: 103-SBWR | Sub-cat: Skip Bucket (10 Yard) | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 390,
    "unitCost": 0
  },
  {
    "requirementName": "Sewage & Vacuum Tanker Services",
    "name": "Sewage Collection, Transport & Disposal at Approved Facility (per M3, 26,000 L tanker)",
    "unit": "m3",
    "description": "Code: (none printed) | Sub-cat: Sewage Removal | Billing: Per M3 ",
    "defaultQuantity": 1,
    "price": 11.5,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Toilets - Rental & Service",
    "name": "Sewage Removal from 4 Feet Toilet Septic Tank",
    "unit": "ea",
    "description": "Code: 2303-4FT SEW | Sub-cat: Toilet Servicing (Sewage Removal / Water Filling) | Billing: Per Service ",
    "defaultQuantity": 1,
    "price": 130,
    "unitCost": 0
  },
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "Skid Loader with TUV Operator - Monthly Rent",
    "unit": "month",
    "description": "Code: 3429-EQUIPR | Sub-cat: Earthmoving & Lifting - Monthly Rent with Operator | Billing: Monthly Rent | Min: Min 260 hrs/month, day shift",
    "defaultQuantity": 1,
    "price": 14500,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Cabins - Sale & Modification",
    "name": "Split AC 1.5 Ton with Installation",
    "unit": "ea",
    "description": "Code: AC | Sub-cat: Cabin Accessories (AC) | Billing: Per Unit ",
    "defaultQuantity": 1,
    "price": 2600,
    "unitCost": 0
  },
  {
    "requirementName": "Fabrication & Industrial Works",
    "name": "Steel Cutting & Washer Welding (per Ton)",
    "unit": "ton",
    "description": "Code: 3416-FACEC | Sub-cat: Steel Cutting & Welding | Billing: Per Ton | Min: Rate applies on actual total tonnage",
    "defaultQuantity": 1,
    "price": 900,
    "unitCost": 0
  },
  {
    "requirementName": "Water Supply",
    "name": "Sweet Water Supply (per M3, 26,000 L tanker)",
    "unit": "m3",
    "description": "Code: 1004-PTBW | Sub-cat: Potable / Sweet Water Supply | Billing: Per M3 ",
    "defaultQuantity": 1,
    "price": 13.5,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "Transportation & Disposal of Non-Hazardous General Waste from 10 Yard Skip Bucket",
    "unit": "trip",
    "description": "Code: 104-SBREL | Sub-cat: Skip Bucket (10 Yard) | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 245,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - General (Non-Hazardous)",
    "name": "Transportation & Disposal of Non-Hazardous General Waste from 20 Yard Hook Loader",
    "unit": "trip",
    "description": "Code: 304-HLREL | Sub-cat: Hook Loader Bucket (16 / 20 Yard) | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 680,
    "unitCost": 0
  },
  {
    "requirementName": "Transportation & Mobilization",
    "name": "Transportation / Mobilization of Portable Toilet to Site (per trip)",
    "unit": "trip",
    "description": "Code: TRANSP / 3401-TRANSP | Sub-cat: Mobilization / De-mobilization | Billing: Per Trip ",
    "defaultQuantity": 1,
    "price": 1500,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 10 Yard Skip Bucket",
    "unit": "trip",
    "description": "Code: 1208 - HSBTRNS | Sub-cat: Hazardous - Container Rent & Transport | Billing: Per Trip | Min: Segregated waste only; 2 waste types cannot share a trip",
    "defaultQuantity": 1,
    "price": 1900,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 20 Yard Hook Loader",
    "unit": "trip",
    "description": "Code: 1208 - HSBTRNS | Sub-cat: Hazardous - Container Rent & Transport | Billing: Per Trip | Min: Segregated waste only; 2 waste types cannot share a trip",
    "defaultQuantity": 1,
    "price": 2100,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Treatment & Disposal - E-Waste (MWAN facility)",
    "unit": "kg",
    "description": "Code: 3406-EWASTE | Sub-cat: Hazardous - Treatment & Disposal | Billing: Per Kg | Min: Min 100 kg per trip",
    "defaultQuantity": 1,
    "price": 2,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Treatment & Disposal - Empty Paint Cans (MWAN facility)",
    "unit": "m3",
    "description": "Code: 1201-HEPAINT | Sub-cat: Hazardous - Treatment & Disposal | Billing: Per M3 | Min: Min 10 M3 per trip",
    "defaultQuantity": 1,
    "price": 210,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Treatment & Disposal - HVAC Filters (MWAN facility)",
    "unit": "ton",
    "description": "Code: 3406-HZDS | Sub-cat: Hazardous - Treatment & Disposal | Billing: Per Ton | Min: Min 1 ton per trip",
    "defaultQuantity": 1,
    "price": 600,
    "unitCost": 0
  },
  {
    "requirementName": "Waste Management - Hazardous",
    "name": "Treatment & Disposal - Pest Control / Maintenance Chemical Cans (MWAN facility)",
    "unit": "ton",
    "description": "Code: 3406-HZDS | Sub-cat: Hazardous - Treatment & Disposal | Billing: Per Ton | Min: Min 1 ton per trip",
    "defaultQuantity": 1,
    "price": 500,
    "unitCost": 0
  },
  {
    "requirementName": "Sewage & Vacuum Tanker Services",
    "name": "Vacuum Tanker 20,000 L - Daily Rental, 24-hr Shift with 2 Drivers",
    "unit": "shift",
    "description": "Code: 903-20TVS | Sub-cat: Vacuum Tanker Rental | Billing: Per Shift (24 hrs) | Min: 24-hr shift, 2 drivers",
    "defaultQuantity": 1,
    "price": 3000,
    "unitCost": 0
  },
  {
    "requirementName": "Sewage & Vacuum Tanker Services",
    "name": "Vacuum Tanker 30,000 L - Sewage Removal from Underground Septic Tank",
    "unit": "ton",
    "description": "Code: 905-30T | Sub-cat: Sewage Removal | Billing: Per Ton | Min: Min 26,000 L per trip (road limit)",
    "defaultQuantity": 1,
    "price": 16.5,
    "unitCost": 0
  },
  {
    "requirementName": "Portable Toilets - Rental & Service",
    "name": "Water Supply for 4 Feet Toilet Tank (300 L)",
    "unit": "tank",
    "description": "Code: 3412 - WTRS | Sub-cat: Toilet Servicing (Sewage Removal / Water Filling) | Billing: Per Tank ",
    "defaultQuantity": 1,
    "price": 70,
    "unitCost": 0
  },
  {
    "requirementName": "Equipment & Vehicle Rental",
    "name": "Wheel Loader with TUV Operator - Monthly Rent",
    "unit": "month",
    "description": "Code: 3429-EQUIPR | Sub-cat: Earthmoving & Lifting - Monthly Rent with Operator | Billing: Monthly Rent | Min: Min 260 hrs/month, day shift",
    "defaultQuantity": 1,
    "price": 16000,
    "unitCost": 0
  }
];

export const FACE_PRICE_BOOK_ENTRIES: FacePriceBookSeed[] = [
  {
    "sku": "LI-001",
    "name": "Portable Cabin Office - Sale (per SQM of built-up area)",
    "legacyTruncatedName": "Cabin Sale - Office / Accommodation - Portable Cabin Office - Sale (per SQM of built-up area)",
    "description": "Portable Cabin Office - Sale (per SQM of built-up area)\n• Quote Code: 3401-POCBN-SL\n• Billing Basis: Per SQM\n• Min Billing: None\n• Sub-Category: Cabin Sale - Office / Accommodation",
    "unitPrice": 1250,
    "category": "Portable Cabins - Sale & Modification",
    "minPrice": 1250,
    "maxPrice": 1250,
    "segmentPricing": {
      "subCategory": "Cabin Sale - Office / Accommodation",
      "quoteCode": "3401-POCBN-SL",
      "uom": "SQM",
      "billingBasis": "Per SQM",
      "minBilling": null,
      "faceCategory": "CAT-01",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-002",
    "name": "Portable Cabin - Special Purpose / Electrical Unit - Sale (per unit)",
    "legacyTruncatedName": "Cabin Sale - Special Purpose (Electrical Unit) - Portable Cabin - Special Purpose / Electrical Unit - Sale (per unit)",
    "description": "Portable Cabin - Special Purpose / Electrical Unit - Sale (per unit)\n• Quote Code: 3401-POCBN-SL\n• Billing Basis: Per Unit\n• Min Billing: None\n• Sub-Category: Cabin Sale - Special Purpose (Electrical Unit)",
    "unitPrice": 25500,
    "category": "Portable Cabins - Sale & Modification",
    "minPrice": 25500,
    "maxPrice": 25500,
    "segmentPricing": {
      "subCategory": "Cabin Sale - Special Purpose (Electrical Unit)",
      "quoteCode": "3401-POCBN-SL",
      "uom": "EA",
      "billingBasis": "Per Unit",
      "minBilling": null,
      "faceCategory": "CAT-01",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-003",
    "name": "Cabin Modification - Door Relocation & Gypsum Board Works",
    "legacyTruncatedName": "Cabin Modification & Repair Works - Cabin Modification - Door Relocation & Gypsum Board Works",
    "description": "Cabin Modification - Door Relocation & Gypsum Board Works\n• Quote Code: 3401-POCBN-SL\n• Billing Basis: Per Job\n• Min Billing: None\n• Sub-Category: Cabin Modification & Repair Works",
    "unitPrice": 1000,
    "category": "Portable Cabins - Sale & Modification",
    "minPrice": 1000,
    "maxPrice": 1000,
    "segmentPricing": {
      "subCategory": "Cabin Modification & Repair Works",
      "quoteCode": "3401-POCBN-SL",
      "uom": "EA",
      "billingBasis": "Per Job",
      "minBilling": null,
      "faceCategory": "CAT-01",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-004",
    "name": "Split AC 1.5 Ton with Installation",
    "legacyTruncatedName": "Cabin Accessories (AC) - Split AC 1.5 Ton with Installation",
    "description": "Split AC 1.5 Ton with Installation\n• Quote Code: AC\n• Billing Basis: Per Unit\n• Min Billing: None\n• Sub-Category: Cabin Accessories (AC)",
    "unitPrice": 2600,
    "category": "Portable Cabins - Sale & Modification",
    "minPrice": 2600,
    "maxPrice": 2600,
    "segmentPricing": {
      "subCategory": "Cabin Accessories (AC)",
      "quoteCode": "AC",
      "uom": "EA",
      "billingBasis": "Per Unit",
      "minBilling": null,
      "faceCategory": "CAT-01",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-005",
    "name": "Portable Mobile Toilet (1.2 x 1.8 x 3 m, on wheels, single occupancy) - Sale",
    "legacyTruncatedName": "Mobile Toilet - Single Occupancy - Portable Mobile Toilet (1.2 x 1.8 x 3 m, on wheels, single occupancy) ",
    "description": "Portable Mobile Toilet (1.2 x 1.8 x 3 m, on wheels, single occupancy) - Sale\n• Quote Code: 607-4FSALE\n• Billing Basis: Per Unit\n• Min Billing: None\n• Sub-Category: Mobile Toilet - Single Occupancy",
    "unitPrice": 13500,
    "category": "Portable Toilets - Sale",
    "minPrice": 13500,
    "maxPrice": 13500,
    "segmentPricing": {
      "subCategory": "Mobile Toilet - Single Occupancy",
      "quoteCode": "607-4FSALE",
      "uom": "EA",
      "billingBasis": "Per Unit",
      "minBilling": null,
      "faceCategory": "CAT-02",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-006",
    "name": "4 Feet Portable Toilet - Monthly Rent",
    "legacyTruncatedName": "4 Feet Toilet - Monthly Rental - 4 Feet Portable Toilet - Monthly Rent",
    "description": "4 Feet Portable Toilet - Monthly Rent\n• Quote Code: 2302-4FTR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: 4 Feet Toilet - Monthly Rental",
    "unitPrice": 500,
    "category": "Portable Toilets - Rental & Service",
    "minPrice": 500,
    "maxPrice": 650,
    "segmentPricing": {
      "subCategory": "4 Feet Toilet - Monthly Rental",
      "quoteCode": "2302-4FTR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-03",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-007",
    "name": "Sewage Removal from 4 Feet Toilet Septic Tank",
    "legacyTruncatedName": "Toilet Servicing (Sewage Removal / Water Filling) - Sewage Removal from 4 Feet Toilet Septic Tank",
    "description": "Sewage Removal from 4 Feet Toilet Septic Tank\n• Quote Code: 2303-4FT SEW\n• Billing Basis: Per Service\n• Min Billing: None\n• Sub-Category: Toilet Servicing (Sewage Removal / Water Filling)",
    "unitPrice": 130,
    "category": "Portable Toilets - Rental & Service",
    "minPrice": 130,
    "maxPrice": 160,
    "segmentPricing": {
      "subCategory": "Toilet Servicing (Sewage Removal / Water Filling)",
      "quoteCode": "2303-4FT SEW",
      "uom": "EA",
      "billingBasis": "Per Service",
      "minBilling": null,
      "faceCategory": "CAT-03",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-008",
    "name": "Water Supply for 4 Feet Toilet Tank (300 L)",
    "legacyTruncatedName": "Toilet Servicing (Sewage Removal / Water Filling) - Water Supply for 4 Feet Toilet Tank (300 L)",
    "description": "Water Supply for 4 Feet Toilet Tank (300 L)\n• Quote Code: 3412 - WTRS\n• Billing Basis: Per Tank\n• Min Billing: None\n• Sub-Category: Toilet Servicing (Sewage Removal / Water Filling)",
    "unitPrice": 70,
    "category": "Portable Toilets - Rental & Service",
    "minPrice": 70,
    "maxPrice": 70,
    "segmentPricing": {
      "subCategory": "Toilet Servicing (Sewage Removal / Water Filling)",
      "quoteCode": "3412 - WTRS",
      "uom": "TANK",
      "billingBasis": "Per Tank",
      "minBilling": null,
      "faceCategory": "CAT-03",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-009",
    "name": "Skid Loader with TUV Operator - Monthly Rent",
    "legacyTruncatedName": "Earthmoving & Lifting - Monthly Rent with Operator - Skid Loader with TUV Operator - Monthly Rent",
    "description": "Skid Loader with TUV Operator - Monthly Rent\n• Quote Code: 3429-EQUIPR\n• Billing Basis: Monthly Rent\n• Min Billing: Min 260 hrs/month, day shift\n• Sub-Category: Earthmoving & Lifting - Monthly Rent with Operator",
    "unitPrice": 14500,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 14500,
    "maxPrice": 14500,
    "segmentPricing": {
      "subCategory": "Earthmoving & Lifting - Monthly Rent with Operator",
      "quoteCode": "3429-EQUIPR",
      "uom": "MONTH",
      "billingBasis": "Monthly Rent",
      "minBilling": "Min 260 hrs/month, day shift",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-010",
    "name": "Excavator with TUV Operator - Monthly Rent",
    "legacyTruncatedName": "Earthmoving & Lifting - Monthly Rent with Operator - Excavator with TUV Operator - Monthly Rent",
    "description": "Excavator with TUV Operator - Monthly Rent\n• Quote Code: 3429-EQUIPR\n• Billing Basis: Monthly Rent\n• Min Billing: Min 260 hrs/month, day shift\n• Sub-Category: Earthmoving & Lifting - Monthly Rent with Operator",
    "unitPrice": 16500,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 16500,
    "maxPrice": 16500,
    "segmentPricing": {
      "subCategory": "Earthmoving & Lifting - Monthly Rent with Operator",
      "quoteCode": "3429-EQUIPR",
      "uom": "MONTH",
      "billingBasis": "Monthly Rent",
      "minBilling": "Min 260 hrs/month, day shift",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-011",
    "name": "10 Ton Boom Truck with TUV Operator - Monthly Rent",
    "legacyTruncatedName": "Earthmoving & Lifting - Monthly Rent with Operator - 10 Ton Boom Truck with TUV Operator - Monthly Rent",
    "description": "10 Ton Boom Truck with TUV Operator - Monthly Rent\n• Quote Code: 3429-EQUIPR\n• Billing Basis: Monthly Rent\n• Min Billing: Min 260 hrs/month, day shift\n• Sub-Category: Earthmoving & Lifting - Monthly Rent with Operator",
    "unitPrice": 18000,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 18000,
    "maxPrice": 18000,
    "segmentPricing": {
      "subCategory": "Earthmoving & Lifting - Monthly Rent with Operator",
      "quoteCode": "3429-EQUIPR",
      "uom": "MONTH",
      "billingBasis": "Monthly Rent",
      "minBilling": "Min 260 hrs/month, day shift",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-012",
    "name": "Wheel Loader with TUV Operator - Monthly Rent",
    "legacyTruncatedName": "Earthmoving & Lifting - Monthly Rent with Operator - Wheel Loader with TUV Operator - Monthly Rent",
    "description": "Wheel Loader with TUV Operator - Monthly Rent\n• Quote Code: 3429-EQUIPR\n• Billing Basis: Monthly Rent\n• Min Billing: Min 260 hrs/month, day shift\n• Sub-Category: Earthmoving & Lifting - Monthly Rent with Operator",
    "unitPrice": 16000,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 16000,
    "maxPrice": 16000,
    "segmentPricing": {
      "subCategory": "Earthmoving & Lifting - Monthly Rent with Operator",
      "quoteCode": "3429-EQUIPR",
      "uom": "MONTH",
      "billingBasis": "Monthly Rent",
      "minBilling": "Min 260 hrs/month, day shift",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-013",
    "name": "16 M3 Dump Truck with Driver - Monthly Rent",
    "legacyTruncatedName": "Trucks - Monthly Rent with Driver - 16 M3 Dump Truck with Driver - Monthly Rent",
    "description": "16 M3 Dump Truck with Driver - Monthly Rent\n• Quote Code: 3429-EQUIPR\n• Billing Basis: Monthly Rent\n• Min Billing: Min 260 hrs/month, day shift\n• Sub-Category: Trucks - Monthly Rent with Driver",
    "unitPrice": 13000,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 13000,
    "maxPrice": 16500,
    "segmentPricing": {
      "subCategory": "Trucks - Monthly Rent with Driver",
      "quoteCode": "3429-EQUIPR",
      "uom": "MONTH",
      "billingBasis": "Monthly Rent",
      "minBilling": "Min 260 hrs/month, day shift",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-014",
    "name": "Diesel Centrifugal Pump 100 m3/hr with 100 m x 2 in Rubber Hoses, 10 bar - Lump Sum (2 weeks)",
    "legacyTruncatedName": "Pumps - Lump Sum Rental - Diesel Centrifugal Pump 100 m3/hr with 100 m x 2 in Rubber Hoses, 10 b",
    "description": "Diesel Centrifugal Pump 100 m3/hr with 100 m x 2 in Rubber Hoses, 10 bar - Lump Sum (2 weeks)\n• Quote Code: (none printed)\n• Billing Basis: Lump Sum (2 weeks)\n• Min Billing: Lump sum covers 2 weeks\n• Sub-Category: Pumps - Lump Sum Rental",
    "unitPrice": 23000,
    "category": "Equipment & Vehicle Rental",
    "minPrice": 23000,
    "maxPrice": 23000,
    "segmentPricing": {
      "subCategory": "Pumps - Lump Sum Rental",
      "quoteCode": "(none printed)",
      "uom": "LS",
      "billingBasis": "Lump Sum (2 weeks)",
      "minBilling": "Lump sum covers 2 weeks",
      "faceCategory": "CAT-04",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-015",
    "name": "Steel Cutting & Washer Welding (per Ton)",
    "legacyTruncatedName": "Steel Cutting & Welding - Steel Cutting & Washer Welding (per Ton)",
    "description": "Steel Cutting & Washer Welding (per Ton)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per Ton\n• Min Billing: Rate applies on actual total tonnage\n• Sub-Category: Steel Cutting & Welding",
    "unitPrice": 900,
    "category": "Fabrication & Industrial Works",
    "minPrice": 900,
    "maxPrice": 900,
    "segmentPricing": {
      "subCategory": "Steel Cutting & Welding",
      "quoteCode": "3416-FACEC",
      "uom": "TON",
      "billingBasis": "Per Ton",
      "minBilling": "Rate applies on actual total tonnage",
      "faceCategory": "CAT-05",
      "legalEntity": "FACEC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-016",
    "name": "Camp - 6x1 Room, Labor Category, 3 meals (Friday)",
    "legacyTruncatedName": "Labor Category Rooms - Camp - 6x1 Room, Labor Category, 3 meals (Friday)",
    "description": "Camp - 6x1 Room, Labor Category, 3 meals (Friday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Labor Category Rooms",
    "unitPrice": 37,
    "category": "Camp Accommodation & Catering",
    "minPrice": 35,
    "maxPrice": 37,
    "segmentPricing": {
      "subCategory": "Labor Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-017",
    "name": "Camp - 6x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "legacyTruncatedName": "Labor Category Rooms - Camp - 6x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "description": "Camp - 6x1 Room, Labor Category, 2 meals (Saturday-Thursday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Labor Category Rooms",
    "unitPrice": 30,
    "category": "Camp Accommodation & Catering",
    "minPrice": 30,
    "maxPrice": 30,
    "segmentPricing": {
      "subCategory": "Labor Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-018",
    "name": "Camp - 4x1 Room, Labor Category, 3 meals (Friday)",
    "legacyTruncatedName": "Labor Category Rooms - Camp - 4x1 Room, Labor Category, 3 meals (Friday)",
    "description": "Camp - 4x1 Room, Labor Category, 3 meals (Friday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Labor Category Rooms",
    "unitPrice": 49,
    "category": "Camp Accommodation & Catering",
    "minPrice": 49,
    "maxPrice": 49,
    "segmentPricing": {
      "subCategory": "Labor Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-019",
    "name": "Camp - 4x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "legacyTruncatedName": "Labor Category Rooms - Camp - 4x1 Room, Labor Category, 2 meals (Saturday-Thursday)",
    "description": "Camp - 4x1 Room, Labor Category, 2 meals (Saturday-Thursday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Labor Category Rooms",
    "unitPrice": 44,
    "category": "Camp Accommodation & Catering",
    "minPrice": 44,
    "maxPrice": 44,
    "segmentPricing": {
      "subCategory": "Labor Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-020",
    "name": "Camp - 2x1 Room, Junior Category, 3 meals (Friday)",
    "legacyTruncatedName": "Junior Category Rooms - Camp - 2x1 Room, Junior Category, 3 meals (Friday)",
    "description": "Camp - 2x1 Room, Junior Category, 3 meals (Friday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Junior Category Rooms",
    "unitPrice": 80,
    "category": "Camp Accommodation & Catering",
    "minPrice": 75,
    "maxPrice": 80,
    "segmentPricing": {
      "subCategory": "Junior Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-021",
    "name": "Camp - 2x1 Room, Junior Category, 2 meals (Saturday-Thursday)",
    "legacyTruncatedName": "Junior Category Rooms - Camp - 2x1 Room, Junior Category, 2 meals (Saturday-Thursday)",
    "description": "Camp - 2x1 Room, Junior Category, 2 meals (Saturday-Thursday)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Junior Category Rooms",
    "unitPrice": 68,
    "category": "Camp Accommodation & Catering",
    "minPrice": 68,
    "maxPrice": 68,
    "segmentPricing": {
      "subCategory": "Junior Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX/DAY",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-022",
    "name": "Camp - 1x1 Room, Junior Category (per room per day)",
    "legacyTruncatedName": "Junior Category Rooms - Camp - 1x1 Room, Junior Category (per room per day)",
    "description": "Camp - 1x1 Room, Junior Category (per room per day)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per Room / Day\n• Min Billing: None\n• Sub-Category: Junior Category Rooms",
    "unitPrice": 130,
    "category": "Camp Accommodation & Catering",
    "minPrice": 130,
    "maxPrice": 130,
    "segmentPricing": {
      "subCategory": "Junior Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "DAY",
      "billingBasis": "Per Room / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-023",
    "name": "Camp - 1x1 Room, Senior Category",
    "legacyTruncatedName": "Senior Category Rooms - Camp - 1x1 Room, Senior Category",
    "description": "Camp - 1x1 Room, Senior Category\n• Quote Code: 3416-FACEC\n• Billing Basis: Per PAX / Day\n• Min Billing: None\n• Sub-Category: Senior Category Rooms",
    "unitPrice": 126,
    "category": "Camp Accommodation & Catering",
    "minPrice": 126,
    "maxPrice": 126,
    "segmentPricing": {
      "subCategory": "Senior Category Rooms",
      "quoteCode": "3416-FACEC",
      "uom": "PAX",
      "billingBasis": "Per PAX / Day",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-024",
    "name": "Camp - Food Packaging Charge (per pack)",
    "legacyTruncatedName": "Camp Add-ons - Camp - Food Packaging Charge (per pack)",
    "description": "Camp - Food Packaging Charge (per pack)\n• Quote Code: 3416-FACEC\n• Billing Basis: Per Pack\n• Min Billing: None\n• Sub-Category: Camp Add-ons",
    "unitPrice": 2,
    "category": "Camp Accommodation & Catering",
    "minPrice": 2,
    "maxPrice": 2,
    "segmentPricing": {
      "subCategory": "Camp Add-ons",
      "quoteCode": "3416-FACEC",
      "uom": "EACH",
      "billingBasis": "Per Pack",
      "minBilling": null,
      "faceCategory": "CAT-06",
      "legalEntity": "FACEC / FTC",
      "_showOnStorefront": false
    }
  },
  {
    "sku": "LI-025",
    "name": "10 Yard Skip Bucket - Monthly Rent (General Waste)",
    "legacyTruncatedName": "Skip Bucket (10 Yard) - 10 Yard Skip Bucket - Monthly Rent (General Waste)",
    "description": "10 Yard Skip Bucket - Monthly Rent (General Waste)\n• Quote Code: 102-SBR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: Skip Bucket (10 Yard)",
    "unitPrice": 100,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 100,
    "maxPrice": 100,
    "segmentPricing": {
      "subCategory": "Skip Bucket (10 Yard)",
      "quoteCode": "102-SBR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-026",
    "name": "Removal of Non-Hazardous Waste from 10 Yard Skip Bucket",
    "legacyTruncatedName": "Skip Bucket (10 Yard) - Removal of Non-Hazardous Waste from 10 Yard Skip Bucket",
    "description": "Removal of Non-Hazardous Waste from 10 Yard Skip Bucket\n• Quote Code: 103-SBWR\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Skip Bucket (10 Yard)",
    "unitPrice": 390,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 390,
    "maxPrice": 400,
    "segmentPricing": {
      "subCategory": "Skip Bucket (10 Yard)",
      "quoteCode": "103-SBWR",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-027",
    "name": "Transportation & Disposal of Non-Hazardous General Waste from 10 Yard Skip Bucket",
    "legacyTruncatedName": "Skip Bucket (10 Yard) - Transportation & Disposal of Non-Hazardous General Waste from 10 Yard ",
    "description": "Transportation & Disposal of Non-Hazardous General Waste from 10 Yard Skip Bucket\n• Quote Code: 104-SBREL\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Skip Bucket (10 Yard)",
    "unitPrice": 245,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 245,
    "maxPrice": 380,
    "segmentPricing": {
      "subCategory": "Skip Bucket (10 Yard)",
      "quoteCode": "104-SBREL",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-028",
    "name": "20 Yard Hook Loader Bucket - Monthly Rent (General Waste)",
    "legacyTruncatedName": "Hook Loader Bucket (16 / 20 Yard) - 20 Yard Hook Loader Bucket - Monthly Rent (General Waste)",
    "description": "20 Yard Hook Loader Bucket - Monthly Rent (General Waste)\n• Quote Code: 302-HLR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: Hook Loader Bucket (16 / 20 Yard)",
    "unitPrice": 200,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 200,
    "maxPrice": 200,
    "segmentPricing": {
      "subCategory": "Hook Loader Bucket (16 / 20 Yard)",
      "quoteCode": "302-HLR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-029",
    "name": "Transportation & Disposal of Non-Hazardous General Waste from 20 Yard Hook Loader",
    "legacyTruncatedName": "Hook Loader Bucket (16 / 20 Yard) - Transportation & Disposal of Non-Hazardous General Waste from 20 Yard ",
    "description": "Transportation & Disposal of Non-Hazardous General Waste from 20 Yard Hook Loader\n• Quote Code: 304-HLREL\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Hook Loader Bucket (16 / 20 Yard)",
    "unitPrice": 680,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 680,
    "maxPrice": 680,
    "segmentPricing": {
      "subCategory": "Hook Loader Bucket (16 / 20 Yard)",
      "quoteCode": "304-HLREL",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-030",
    "name": "16 Yard Hook Loader Bucket - Monthly Rent (Construction & General Waste)",
    "legacyTruncatedName": "Hook Loader Bucket (16 / 20 Yard) - 16 Yard Hook Loader Bucket - Monthly Rent (Construction & General Wast",
    "description": "16 Yard Hook Loader Bucket - Monthly Rent (Construction & General Waste)\n• Quote Code: 3404-HKR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: Hook Loader Bucket (16 / 20 Yard)",
    "unitPrice": 0,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 0,
    "maxPrice": 0,
    "segmentPricing": {
      "subCategory": "Hook Loader Bucket (16 / 20 Yard)",
      "quoteCode": "3404-HKR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-031",
    "name": "Removal of Non-Hazardous Construction Waste from 16 Yard Hook Loader",
    "legacyTruncatedName": "Hook Loader Bucket (16 / 20 Yard) - Removal of Non-Hazardous Construction Waste from 16 Yard Hook Loader",
    "description": "Removal of Non-Hazardous Construction Waste from 16 Yard Hook Loader\n• Quote Code: 3405-HKC\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Hook Loader Bucket (16 / 20 Yard)",
    "unitPrice": 600,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 600,
    "maxPrice": 600,
    "segmentPricing": {
      "subCategory": "Hook Loader Bucket (16 / 20 Yard)",
      "quoteCode": "3405-HKC",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-032",
    "name": "Removal of Non-Hazardous (General) Waste from 16 Yard Hook Loader",
    "legacyTruncatedName": "Hook Loader Bucket (16 / 20 Yard) - Removal of Non-Hazardous (General) Waste from 16 Yard Hook Loader",
    "description": "Removal of Non-Hazardous (General) Waste from 16 Yard Hook Loader\n• Quote Code: 3405-HKC\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Hook Loader Bucket (16 / 20 Yard)",
    "unitPrice": 620,
    "category": "Waste Management - General (Non-Hazardous)",
    "minPrice": 620,
    "maxPrice": 620,
    "segmentPricing": {
      "subCategory": "Hook Loader Bucket (16 / 20 Yard)",
      "quoteCode": "3405-HKC",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-07",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-033",
    "name": "10 Yard Skip Bucket - Monthly Rent (Hazardous Class)",
    "legacyTruncatedName": "Hazardous - Container Rent & Transport - 10 Yard Skip Bucket - Monthly Rent (Hazardous Class)",
    "description": "10 Yard Skip Bucket - Monthly Rent (Hazardous Class)\n• Quote Code: 102-SBR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: Hazardous - Container Rent & Transport",
    "unitPrice": 100,
    "category": "Waste Management - Hazardous",
    "minPrice": 100,
    "maxPrice": 100,
    "segmentPricing": {
      "subCategory": "Hazardous - Container Rent & Transport",
      "quoteCode": "102-SBR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-034",
    "name": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 10 Yard Skip Bucket",
    "legacyTruncatedName": "Hazardous - Container Rent & Transport - Transportation of Hazardous Waste (MWAN licensed vehicle) - 10 Yard Sk",
    "description": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 10 Yard Skip Bucket\n• Quote Code: 1208 - HSBTRNS\n• Billing Basis: Per Trip\n• Min Billing: Segregated waste only; 2 waste types cannot share a trip\n• Sub-Category: Hazardous - Container Rent & Transport",
    "unitPrice": 1900,
    "category": "Waste Management - Hazardous",
    "minPrice": 1900,
    "maxPrice": 1900,
    "segmentPricing": {
      "subCategory": "Hazardous - Container Rent & Transport",
      "quoteCode": "1208 - HSBTRNS",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": "Segregated waste only; 2 waste types cannot share a trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-035",
    "name": "20 Yard Hook Loader Bucket - Monthly Rent (Hazardous Class)",
    "legacyTruncatedName": "Hazardous - Container Rent & Transport - 20 Yard Hook Loader Bucket - Monthly Rent (Hazardous Class)",
    "description": "20 Yard Hook Loader Bucket - Monthly Rent (Hazardous Class)\n• Quote Code: 3404-HKR\n• Billing Basis: Monthly Rent\n• Min Billing: None\n• Sub-Category: Hazardous - Container Rent & Transport",
    "unitPrice": 0,
    "category": "Waste Management - Hazardous",
    "minPrice": 0,
    "maxPrice": 0,
    "segmentPricing": {
      "subCategory": "Hazardous - Container Rent & Transport",
      "quoteCode": "3404-HKR",
      "uom": "EA",
      "billingBasis": "Monthly Rent",
      "minBilling": null,
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-036",
    "name": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 20 Yard Hook Loader",
    "legacyTruncatedName": "Hazardous - Container Rent & Transport - Transportation of Hazardous Waste (MWAN licensed vehicle) - 20 Yard Ho",
    "description": "Transportation of Hazardous Waste (MWAN licensed vehicle) - 20 Yard Hook Loader\n• Quote Code: 1208 - HSBTRNS\n• Billing Basis: Per Trip\n• Min Billing: Segregated waste only; 2 waste types cannot share a trip\n• Sub-Category: Hazardous - Container Rent & Transport",
    "unitPrice": 2100,
    "category": "Waste Management - Hazardous",
    "minPrice": 2100,
    "maxPrice": 2100,
    "segmentPricing": {
      "subCategory": "Hazardous - Container Rent & Transport",
      "quoteCode": "1208 - HSBTRNS",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": "Segregated waste only; 2 waste types cannot share a trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-037",
    "name": "Treatment & Disposal - Pest Control / Maintenance Chemical Cans (MWAN facility)",
    "legacyTruncatedName": "Hazardous - Treatment & Disposal - Treatment & Disposal - Pest Control / Maintenance Chemical Cans (MWAN ",
    "description": "Treatment & Disposal - Pest Control / Maintenance Chemical Cans (MWAN facility)\n• Quote Code: 3406-HZDS\n• Billing Basis: Per Ton\n• Min Billing: Min 1 ton per trip\n• Sub-Category: Hazardous - Treatment & Disposal",
    "unitPrice": 500,
    "category": "Waste Management - Hazardous",
    "minPrice": 500,
    "maxPrice": 500,
    "segmentPricing": {
      "subCategory": "Hazardous - Treatment & Disposal",
      "quoteCode": "3406-HZDS",
      "uom": "TON",
      "billingBasis": "Per Ton",
      "minBilling": "Min 1 ton per trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-038",
    "name": "Treatment & Disposal - HVAC Filters (MWAN facility)",
    "legacyTruncatedName": "Hazardous - Treatment & Disposal - Treatment & Disposal - HVAC Filters (MWAN facility)",
    "description": "Treatment & Disposal - HVAC Filters (MWAN facility)\n• Quote Code: 3406-HZDS\n• Billing Basis: Per Ton\n• Min Billing: Min 1 ton per trip\n• Sub-Category: Hazardous - Treatment & Disposal",
    "unitPrice": 600,
    "category": "Waste Management - Hazardous",
    "minPrice": 600,
    "maxPrice": 600,
    "segmentPricing": {
      "subCategory": "Hazardous - Treatment & Disposal",
      "quoteCode": "3406-HZDS",
      "uom": "TON",
      "billingBasis": "Per Ton",
      "minBilling": "Min 1 ton per trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-039",
    "name": "Treatment & Disposal - Empty Paint Cans (MWAN facility)",
    "legacyTruncatedName": "Hazardous - Treatment & Disposal - Treatment & Disposal - Empty Paint Cans (MWAN facility)",
    "description": "Treatment & Disposal - Empty Paint Cans (MWAN facility)\n• Quote Code: 1201-HEPAINT\n• Billing Basis: Per M3\n• Min Billing: Min 10 M3 per trip\n• Sub-Category: Hazardous - Treatment & Disposal",
    "unitPrice": 210,
    "category": "Waste Management - Hazardous",
    "minPrice": 210,
    "maxPrice": 210,
    "segmentPricing": {
      "subCategory": "Hazardous - Treatment & Disposal",
      "quoteCode": "1201-HEPAINT",
      "uom": "M3",
      "billingBasis": "Per M3",
      "minBilling": "Min 10 M3 per trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-040",
    "name": "Treatment & Disposal - E-Waste (MWAN facility)",
    "legacyTruncatedName": "Hazardous - Treatment & Disposal - Treatment & Disposal - E-Waste (MWAN facility)",
    "description": "Treatment & Disposal - E-Waste (MWAN facility)\n• Quote Code: 3406-EWASTE\n• Billing Basis: Per Kg\n• Min Billing: Min 100 kg per trip\n• Sub-Category: Hazardous - Treatment & Disposal",
    "unitPrice": 2,
    "category": "Waste Management - Hazardous",
    "minPrice": 2,
    "maxPrice": 2,
    "segmentPricing": {
      "subCategory": "Hazardous - Treatment & Disposal",
      "quoteCode": "3406-EWASTE",
      "uom": "KG",
      "billingBasis": "Per Kg",
      "minBilling": "Min 100 kg per trip",
      "faceCategory": "CAT-08",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-041",
    "name": "Vacuum Tanker 30,000 L - Sewage Removal from Underground Septic Tank",
    "legacyTruncatedName": "Sewage Removal - Vacuum Tanker 30,000 L - Sewage Removal from Underground Septic Tank",
    "description": "Vacuum Tanker 30,000 L - Sewage Removal from Underground Septic Tank\n• Quote Code: 905-30T\n• Billing Basis: Per Ton\n• Min Billing: Min 26,000 L per trip (road limit)\n• Sub-Category: Sewage Removal",
    "unitPrice": 16.5,
    "category": "Sewage & Vacuum Tanker Services",
    "minPrice": 16.5,
    "maxPrice": 16.5,
    "segmentPricing": {
      "subCategory": "Sewage Removal",
      "quoteCode": "905-30T",
      "uom": "TON",
      "billingBasis": "Per Ton",
      "minBilling": "Min 26,000 L per trip (road limit)",
      "faceCategory": "CAT-09",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-042",
    "name": "Sewage Collection, Transport & Disposal at Approved Facility (per M3, 26,000 L tanker)",
    "legacyTruncatedName": "Sewage Removal - Sewage Collection, Transport & Disposal at Approved Facility (per M3, ",
    "description": "Sewage Collection, Transport & Disposal at Approved Facility (per M3, 26,000 L tanker)\n• Quote Code: (none printed)\n• Billing Basis: Per M3\n• Min Billing: None\n• Sub-Category: Sewage Removal",
    "unitPrice": 11.5,
    "category": "Sewage & Vacuum Tanker Services",
    "minPrice": 11.5,
    "maxPrice": 11.5,
    "segmentPricing": {
      "subCategory": "Sewage Removal",
      "quoteCode": "(none printed)",
      "uom": "M3",
      "billingBasis": "Per M3",
      "minBilling": null,
      "faceCategory": "CAT-09",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-043",
    "name": "Vacuum Tanker 20,000 L - Daily Rental, 24-hr Shift with 2 Drivers",
    "legacyTruncatedName": "Vacuum Tanker Rental - Vacuum Tanker 20,000 L - Daily Rental, 24-hr Shift with 2 Drivers",
    "description": "Vacuum Tanker 20,000 L - Daily Rental, 24-hr Shift with 2 Drivers\n• Quote Code: 903-20TVS\n• Billing Basis: Per Shift (24 hrs)\n• Min Billing: 24-hr shift, 2 drivers\n• Sub-Category: Vacuum Tanker Rental",
    "unitPrice": 3000,
    "category": "Sewage & Vacuum Tanker Services",
    "minPrice": 3000,
    "maxPrice": 3000,
    "segmentPricing": {
      "subCategory": "Vacuum Tanker Rental",
      "quoteCode": "903-20TVS",
      "uom": "SHIFT",
      "billingBasis": "Per Shift (24 hrs)",
      "minBilling": "24-hr shift, 2 drivers",
      "faceCategory": "CAT-09",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-044",
    "name": "Potable Water Supply - 26 M3 per trip (30 M3 tanker)",
    "legacyTruncatedName": "Potable / Sweet Water Supply - Potable Water Supply - 26 M3 per trip (30 M3 tanker)",
    "description": "Potable Water Supply - 26 M3 per trip (30 M3 tanker)\n• Quote Code: 1004-30PW\n• Billing Basis: Per Trip\n• Min Billing: Max 26 M3 per trip (road limit); 30 min discharge wait\n• Sub-Category: Potable / Sweet Water Supply",
    "unitPrice": 550,
    "category": "Water Supply",
    "minPrice": 525,
    "maxPrice": 550,
    "segmentPricing": {
      "subCategory": "Potable / Sweet Water Supply",
      "quoteCode": "1004-30PW",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": "Max 26 M3 per trip (road limit); 30 min discharge wait",
      "faceCategory": "CAT-10",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-045",
    "name": "Potable Water Supply - 20,000 L per trip",
    "legacyTruncatedName": "Potable / Sweet Water Supply - Potable Water Supply - 20,000 L per trip",
    "description": "Potable Water Supply - 20,000 L per trip\n• Quote Code: 1007- 20PW\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Potable / Sweet Water Supply",
    "unitPrice": 450,
    "category": "Water Supply",
    "minPrice": 450,
    "maxPrice": 450,
    "segmentPricing": {
      "subCategory": "Potable / Sweet Water Supply",
      "quoteCode": "1007- 20PW",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-10",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-046",
    "name": "Potable Water Supply - 12 M3 per trip",
    "legacyTruncatedName": "Potable / Sweet Water Supply - Potable Water Supply - 12 M3 per trip",
    "description": "Potable Water Supply - 12 M3 per trip\n• Quote Code: 1003-12PW\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Potable / Sweet Water Supply",
    "unitPrice": 300,
    "category": "Water Supply",
    "minPrice": 300,
    "maxPrice": 300,
    "segmentPricing": {
      "subCategory": "Potable / Sweet Water Supply",
      "quoteCode": "1003-12PW",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-10",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-047",
    "name": "Sweet Water Supply (per M3, 26,000 L tanker)",
    "legacyTruncatedName": "Potable / Sweet Water Supply - Sweet Water Supply (per M3, 26,000 L tanker)",
    "description": "Sweet Water Supply (per M3, 26,000 L tanker)\n• Quote Code: 1004-PTBW\n• Billing Basis: Per M3\n• Min Billing: None\n• Sub-Category: Potable / Sweet Water Supply",
    "unitPrice": 13.5,
    "category": "Water Supply",
    "minPrice": 13.5,
    "maxPrice": 13.5,
    "segmentPricing": {
      "subCategory": "Potable / Sweet Water Supply",
      "quoteCode": "1004-PTBW",
      "uom": "M3",
      "billingBasis": "Per M3",
      "minBilling": null,
      "faceCategory": "CAT-10",
      "legalEntity": "FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-048",
    "name": "Mobilization of Portable Cabins to Site (per trip)",
    "legacyTruncatedName": "Mobilization / De-mobilization - Mobilization of Portable Cabins to Site (per trip)",
    "description": "Mobilization of Portable Cabins to Site (per trip)\n• Quote Code: 1401-MOB\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Mobilization / De-mobilization",
    "unitPrice": 5500,
    "category": "Transportation & Mobilization",
    "minPrice": 5500,
    "maxPrice": 5500,
    "segmentPricing": {
      "subCategory": "Mobilization / De-mobilization",
      "quoteCode": "1401-MOB",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-11",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-049",
    "name": "Transportation / Mobilization of Portable Toilet to Site (per trip)",
    "legacyTruncatedName": "Mobilization / De-mobilization - Transportation / Mobilization of Portable Toilet to Site (per trip)",
    "description": "Transportation / Mobilization of Portable Toilet to Site (per trip)\n• Quote Code: TRANSP / 3401-TRANSP\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Mobilization / De-mobilization",
    "unitPrice": 1500,
    "category": "Transportation & Mobilization",
    "minPrice": 1500,
    "maxPrice": 1500,
    "segmentPricing": {
      "subCategory": "Mobilization / De-mobilization",
      "quoteCode": "TRANSP / 3401-TRANSP",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-11",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-050",
    "name": "De-Mobilization of Portable Toilet from Site (per trip)",
    "legacyTruncatedName": "Mobilization / De-mobilization - De-Mobilization of Portable Toilet from Site (per trip)",
    "description": "De-Mobilization of Portable Toilet from Site (per trip)\n• Quote Code: 3401-TRANSP\n• Billing Basis: Per Trip\n• Min Billing: None\n• Sub-Category: Mobilization / De-mobilization",
    "unitPrice": 1500,
    "category": "Transportation & Mobilization",
    "minPrice": 1500,
    "maxPrice": 1500,
    "segmentPricing": {
      "subCategory": "Mobilization / De-mobilization",
      "quoteCode": "3401-TRANSP",
      "uom": "TRIP",
      "billingBasis": "Per Trip",
      "minBilling": null,
      "faceCategory": "CAT-11",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  },
  {
    "sku": "LI-051",
    "name": "Flat Bed Trailer - Hourly (transport within site locations)",
    "legacyTruncatedName": "Haulage (Hourly) - Flat Bed Trailer - Hourly (transport within site locations)",
    "description": "Flat Bed Trailer - Hourly (transport within site locations)\n• Quote Code: (none printed)\n• Billing Basis: Per Hour\n• Min Billing: Min 8 trips per mobilization; request 2 days ahead\n• Sub-Category: Haulage (Hourly)",
    "unitPrice": 550,
    "category": "Transportation & Mobilization",
    "minPrice": 550,
    "maxPrice": 550,
    "segmentPricing": {
      "subCategory": "Haulage (Hourly)",
      "quoteCode": "(none printed)",
      "uom": "HOUR",
      "billingBasis": "Per Hour",
      "minBilling": "Min 8 trips per mobilization; request 2 days ahead",
      "faceCategory": "CAT-11",
      "legalEntity": "FACEC / FFHAT",
      "_showOnStorefront": true
    }
  }
];
