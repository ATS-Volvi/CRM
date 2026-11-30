import { useQuery } from "@tanstack/react-query";
import { apiClient } from "../lib/apiClient";

export interface DiscoveryQuestion {
  id: string;
  title: string;
  tag?: string;
  prompt?: string;
  options: string[];
}

export interface DiscoveryDivision {
  id: string;
  name: string;
  hint: string;
  questions: DiscoveryQuestion[];
}

export const DISCOVERY_SETTING_KEY = "discovery_call_playbooks";

export const DEFAULT_DISCOVERY_DIVISIONS: DiscoveryDivision[] = [
  {
    id: "cat_01_portable_cabins",
    name: "CAT-01: Portable Cabins – Sale & Modification (FACEC)",
    hint: "Portable Cabins (Per SQM / Unit): Confirm cabin dimensions, layout, AC/electrical specs, and modification scope.",
    questions: [
      {
        id: "cat01_q1",
        title: "Cabin Purpose & Scope Type",
        tag: "Pricing Basis (SQM / Unit)",
        prompt: "Is this a new cabin purchase (office/accommodation/electrical), or modification/repair of an existing cabin?",
        options: [
          "Cabin Sale: Site Office / Accommodation (Per SQM)",
          "Cabin Sale: Special Purpose / Electrical Unit (Per Unit)",
          "Cabin Modification: Door Relocation & Gypsum Board Works",
          "Cabin Repair / Refurbishment Works",
          "Cabin Accessories: Split AC Supply & Installation"
        ]
      },
      {
        id: "cat01_q2",
        title: "Dimensions, Quantity & Built-Up Area",
        tag: "SQM Calculation",
        prompt: "What are the cabin dimensions (e.g. 12x3m, 6x3m), total units needed, and approximate SQM?",
        options: [
          "Size: 12m × 3m (36 SQM Standard Office)",
          "Size: 6m × 3m (18 SQM Compact Unit)",
          "Size: Custom / Multi-Unit Joined Complex",
          "Qty: 1 to 3 Units",
          "Qty: 4 to 10 Units",
          "Qty: 10+ Units Project Batch"
        ]
      },
      {
        id: "cat01_q3",
        title: "Fit-Out, AC & Electrical Specifications",
        tag: "MEP & Accessories",
        prompt: "Do you require split AC units, partition walls, pantry/washroom, or Aramco/SABIC fire-rated spec?",
        options: [
          "Standard Commercial Spec (Sandwich Panel + Vinyl Floor)",
          "Aramco / SABIC Fire-Rated Spec Required",
          "Include Split AC Units (1.5T / 2T)",
          "Include Internal Partitions & Executive Restroom",
          "Include Electrical DB, Lighting & Data Points"
        ]
      },
      {
        id: "cat01_q4",
        title: "Delivery, Crane Offloading & Site Pad",
        tag: "CAT-11 Mob/Demob",
        prompt: "Is the site pad leveled, and should we include flatbed transport + crane offloading?",
        options: [
          "Include Flatbed Transport & Crane Offloading",
          "Client Handles Offloading at Site (Delivery Only)",
          "Site Pad Leveled & Compacted Ready",
          "Site Inspection Required Before Fabrication"
        ]
      }
    ]
  },
  {
    id: "cat_02_portable_toilets_sale",
    name: "CAT-02: Portable Toilets – Sale (FACEC)",
    hint: "Portable Toilets Sale (Per Unit): Confirm unit count, Western/Eastern spec, water/waste tank capacity & delivery.",
    questions: [
      {
        id: "cat02_q1",
        title: "Unit Type & Quantity",
        tag: "Unit Pricing",
        prompt: "How many single-occupancy mobile toilets are required, and what fixture type?",
        options: [
          "Mobile Toilet – Single Occupancy (Western Seat)",
          "Mobile Toilet – Single Occupancy (Eastern / Squat)",
          "VIP / Executive Portable Toilet with Washbasin",
          "Qty: 1 to 5 Units",
          "Qty: 6 to 20 Units",
          "Qty: 20+ Units Bulk Order"
        ]
      },
      {
        id: "cat02_q2",
        title: "Build Spec, Tanks & Accessories",
        tag: "Spec & Compliance",
        prompt: "Do units need integrated freshwater/holding tanks, exhaust fan, lighting, or heavy-duty fiberglass?",
        options: [
          "Integrated Fresh Water & Waste Holding Tanks",
          "Direct Plumbing / Sewer Hookup Ready",
          "Heavy-Duty FRP / Industrial Grade Body",
          "Include LED Light, Exhaust Fan & Mirror"
        ]
      },
      {
        id: "cat02_q3",
        title: "Delivery & Mobilization",
        tag: "Logistics",
        prompt: "Where is delivery required, and do you need us to offload & position units on site?",
        options: [
          "Include Delivery & Positioning to Site",
          "Client Pickup from FACEC Yard",
          "Urgent Delivery (< 48 Hours)",
          "Standard Lead Time (3–7 Days)"
        ]
      }
    ]
  },
  {
    id: "cat_03_portable_toilets_rental",
    name: "CAT-03: Portable Toilets – Rental & Service (FFHAT)",
    hint: "Portable Toilets Rental (Monthly Rent + Per Service): Confirm unit count, rental duration, sewage/water service frequency.",
    questions: [
      {
        id: "cat03_q1",
        title: "Rental Quantity & Duration",
        tag: "Monthly Rent Basis",
        prompt: "How many 4ft portable toilets do you need, and for how many months?",
        options: [
          "4 Feet Portable Toilet – Monthly Rental",
          "Qty: 1 to 5 Units",
          "Qty: 6 to 15 Units",
          "Qty: 15+ Units Site Deployment",
          "Duration: 1 to 3 Months",
          "Duration: 3 to 12+ Months (Long-Term)"
        ]
      },
      {
        id: "cat03_q2",
        title: "Sewage Removal & Water Filling Cadence",
        tag: "Recurring Servicing",
        prompt: "How frequently do you need vacuum sewage removal, freshwater refill, and chemical sanitization?",
        options: [
          "Servicing: Daily (High-Headcount Site)",
          "Servicing: 3 Times / Week",
          "Servicing: Weekly Standard Service",
          "Servicing: On-Call / Per Service Basis",
          "Include Water Refill + Deodorizer & Consumables"
        ]
      },
      {
        id: "cat03_q3",
        title: "Mobilization, Site Access & Placement",
        tag: "Mob/Demob & Gate Pass",
        prompt: "Are units placed in a single zone or multiple gates, and does the service truck need Aramco/RCJY access?",
        options: [
          "Single Location Cluster Placement",
          "Multiple Spread-Out Locations on Site",
          "Service Vacuum Truck Requires Aramco/SABIC Gate Pass",
          "Include Mob & Demob Charges in Quote"
        ]
      }
    ]
  },
  {
    id: "cat_04_equipment_rental",
    name: "CAT-04: Equipment & Vehicle Rental (FACEC / FFHAT)",
    hint: "Equipment Rental (Monthly / Lump Sum): Confirm machine/truck type, wet vs dry rate, operator certs & shift schedule.",
    questions: [
      {
        id: "cat04_q1",
        title: "Equipment / Vehicle Category",
        tag: "Fleet Selection",
        prompt: "Which equipment or vehicles do you need (earthmoving/lifting, trucks with driver, or dewatering/transfer pumps)?",
        options: [
          "Earthmoving & Lifting (Crane / Forklift / Loader / Excavator)",
          "Trucks with Driver (Flatbed / Boom Truck / Tipper / Tanker)",
          "Pumps – Lump Sum Rental (Dewatering / Transfer)",
          "Super Sucker / Vacuum Tanker Unit",
          "Light Commercial Vehicles / Crew Buses"
        ]
      },
      {
        id: "cat04_q2",
        title: "Capacity, Tonnage & Working Spec",
        tag: "Sizing & Rate",
        prompt: "What tonnage/capacity is required (e.g. 25T/50T crane, 3T/7T forklift, pump flow rate)?",
        options: [
          "Light Capacity (< 15 Tons / 3T–5T Forklift)",
          "Medium Capacity (25T to 50T Crane / Boom Truck)",
          "Heavy Capacity (50T to 100T+ Crane / Heavy Loader)",
          "Pump: High-Flow Dewatering / Slurry Pump"
        ]
      },
      {
        id: "cat04_q3",
        title: "Third-Party Inspection & Operator Badging",
        tag: "Gate Rejection Risk",
        prompt: "Does machine and operator require Saudi Aramco sticker/cards, TUV certification, or SABIC plant induction?",
        options: [
          "Saudi Aramco Certified Operator & Machine Sticker",
          "TUV Third-Party Certified & Valid Sticker",
          "SABIC / RCJY Plant Entry Induction Badge",
          "Standard Commercial Site Induction"
        ]
      },
      {
        id: "cat04_q4",
        title: "Rental Terms & Shift Schedule",
        tag: "Commercial Rate Basis",
        prompt: "Is this Wet Rate (operator + fuel) or Dry Rate, monthly vs lump sum, and 10h single shift or 24/7?",
        options: [
          "Wet Rate (Certified Operator/Driver + Fuel + Maintenance)",
          "Dry Rate (Bare Equipment – Client Supplies Fuel & Driver)",
          "Monthly Rental (260 Hours / 10h Single Shift)",
          "24/7 Continuous Double Shift",
          "Lump Sum / Short-Term Spot Rental"
        ]
      }
    ]
  },
  {
    id: "cat_05_fabrication_industrial",
    name: "CAT-05: Fabrication & Industrial Works (FACEC)",
    hint: "Fabrication Works (Per Ton): Confirm steel tonnage, drawings/BOQ, welding standard & material supply scope.",
    questions: [
      {
        id: "cat05_q1",
        title: "Fabrication Scope & Work Type",
        tag: "Per Ton / Job Basis",
        prompt: "What industrial fabrication is needed (steel cutting, washer welding, structural steel, skids, or supports)?",
        options: [
          "Steel Cutting & Washer Welding (Yard Fabrication – Per Ton)",
          "Structural Steel / Platforms / Pipe Supports",
          "Custom Skids, Frames & Industrial Enclosures",
          "On-Site Welding & Modification Works"
        ]
      },
      {
        id: "cat05_q2",
        title: "Estimated Tonnage & Material Supply",
        tag: "Commercial Basis",
        prompt: "What is the estimated tonnage, and is raw steel free-issued by client or supplied by FACEC?",
        options: [
          "Volume: < 5 Metric Tons",
          "Volume: 5 to 25 Metric Tons",
          "Volume: 25+ Metric Tons Batch",
          "Material: Free-Issued by Client (Labor & Shop Only)",
          "Material: Turnkey Supply & Fabrication by FACEC"
        ]
      },
      {
        id: "cat05_q3",
        title: "Drawings, QA/QC & Surface Treatment",
        tag: "Technical Compliance",
        prompt: "Are IFC drawings ready, and do you require NDT testing, sandblasting, or epoxy painting/galvanizing?",
        options: [
          "IFC Fabrication Drawings / BOQ Available",
          "WPS / Certified Welder Qualification Required",
          "NDT Inspection (UT / RT / MPI / DPI) Required",
          "Sandblasting & Industrial Epoxy Coating / Galvanizing"
        ]
      }
    ]
  },
  {
    id: "cat_06_camp_accommodation",
    name: "CAT-06: Camp Accommodation & Catering (FACEC / FTC)",
    hint: "Camp & Catering (Per PAX / Day): Confirm PAX headcount, room tier (Labor/Junior/Senior), catering & duration.",
    questions: [
      {
        id: "cat06_q1",
        title: "Room Category & PAX Headcount",
        tag: "Per PAX / Day Rate",
        prompt: "How many personnel (PAX) need accommodation, and across which room categories (Labor, Junior, Senior)?",
        options: [
          "Labor Category Rooms (Shared 4–6 PAX)",
          "Junior Category Rooms (Shared 2 PAX / Technicians)",
          "Senior Category Rooms (Single Ensuite / Engineers)",
          "Headcount: 10 to 50 PAX",
          "Headcount: 50 to 200 PAX",
          "Headcount: 200+ PAX Large Mobilization"
        ]
      },
      {
        id: "cat06_q2",
        title: "Catering, Meals & Dietary Plan",
        tag: "Catering Package",
        prompt: "Do you require full 3-meal catering (Breakfast/Lunch/Dinner + packed lunch boxes) and specific cuisine menus?",
        options: [
          "Full Board: 3 Meals / Day (Dining Hall + Packed Lunch)",
          "Accommodation Only (No Catering)",
          "Multi-National Menu (Asian / Arabic / Western)",
          "Ramadan / Night-Shift Meal Schedule Required"
        ]
      },
      {
        id: "cat06_q3",
        title: "Camp Location, Add-Ons & Contract Duration",
        tag: "Jafurah / Camp Add-Ons",
        prompt: "Is this for Jafurah Camp or another project camp, what add-ons are needed (laundry, Wi-Fi, gym), and how long?",
        options: [
          "Location: Jafurah Camp Facility",
          "Add-Ons: Laundry, Housekeeping & High-Speed Wi-Fi",
          "Add-Ons: Recreation / Gym & Prayer Hall Access",
          "Duration: Short-Term Shutdown (1–3 Months)",
          "Duration: Long-Term Project Contract (6–24 Months)"
        ]
      }
    ]
  },
  {
    id: "cat_07_waste_general",
    name: "CAT-07: Waste Management – General / Non-Hazardous (FFHAT)",
    hint: "General Waste (Monthly Skip Rent + Per Trip): Confirm skip/hook-loader bucket size, waste type & pickup frequency.",
    questions: [
      {
        id: "cat07_q1",
        title: "Container / Skip Bucket Type & Size",
        tag: "Monthly Container Rent",
        prompt: "Do you need 10-Yard Skip Buckets or 16/20-Yard Hook-Loader Buckets, and how many units?",
        options: [
          "10-Yard Skip Bucket (Monthly Rental)",
          "16-Yard Hook-Loader Bucket (Monthly Rental)",
          "20-Yard Hook-Loader Bucket (Monthly Rental)",
          "Qty: 1 to 3 Containers",
          "Qty: 4 to 10+ Containers"
        ]
      },
      {
        id: "cat07_q2",
        title: "General Waste Stream Type",
        tag: "Disposal Landfill",
        prompt: "What type of non-hazardous waste is being collected (municipal/camp, wood/packaging, or construction debris)?",
        options: [
          "General Municipal / Camp & Office Waste",
          "Construction & Demolition Debris (Concrete / Rubble)",
          "Industrial Packaging / Wood Pallets / Scrap",
          "Green / Landscaping Waste"
        ]
      },
      {
        id: "cat07_q3",
        title: "Collection Frequency & Manifesting",
        tag: "Per-Trip Billing",
        prompt: "How often should buckets be swapped/emptied, and do you need weighbridge tickets / municipality receipts?",
        options: [
          "Pickup: Daily / High-Volume Site",
          "Pickup: 2 to 3 Times / Week",
          "Pickup: Weekly Scheduled Swap",
          "Pickup: On-Call Per Trip",
          "Weighbridge Slip & Municipality Disposal Receipt Required"
        ]
      }
    ]
  },
  {
    id: "cat_08_waste_hazardous",
    name: "CAT-08: Waste Management – Hazardous (FFHAT)",
    hint: "Hazardous Waste (MWAN Licensed): Confirm waste state, MSDS/lab assay, container type, volume & Bee'ah/EDCO disposal.",
    questions: [
      {
        id: "cat08_q1",
        title: "Physical State & HazMat Containment",
        tag: "Container & Vehicle",
        prompt: "Is hazardous waste liquid, oily sludge, or solid? Stored in drums, IBCs, sumps, or need HazMat skips?",
        options: [
          "State: Pumpable Liquid / Chemical Slurry",
          "State: Viscous Heavy / Oily Sludge",
          "State: Solid Contaminated Soil / Filters / Cake",
          "Containment: 1,000L IBC Tanks / 55-Gallon UN Drums",
          "Containment: Lined HazMat Skip / Covered Roll-Off Required",
          "Containment: Underground Sump / Concrete Pit"
        ]
      },
      {
        id: "cat08_q2",
        title: "Hazard Classification & MSDS / Lab Assay",
        tag: "MWAN / Gate Pass",
        prompt: "Do you have an MSDS or lab analysis? Is it hydrocarbon, acidic/caustic, or toxic/H2S?",
        options: [
          "MSDS / Certified Lab Assay Available",
          "Hazard: Hydrocarbon / Oily Waste / Spent Lube Oil",
          "Hazard: Acidic / Caustic Corrosive Chemical",
          "Hazard: Contaminated PPE / Rags / Empty Chemical Drums",
          "Hazard: High H2S / Toxic Volatiles Present"
        ]
      },
      {
        id: "cat08_q3",
        title: "Total Volume & Removal Cadence",
        tag: "Per Trip / Ton / m³ / Kg",
        prompt: "What is the estimated volume (tons, m³, or kg) and is this a one-time clearance or recurring contract?",
        options: [
          "Volume: Small Batch (< 10 Tons / < 10 m³)",
          "Volume: Medium Batch (10 to 50 Tons / m³)",
          "Volume: Large Project (50+ Tons / m³)",
          "Cadence: One-Time Rapid Clearance",
          "Cadence: Recurring Scheduled HazMat Hauling"
        ]
      },
      {
        id: "cat08_q4",
        title: "MWAN Manifest & Mandated Treatment Facility",
        tag: "NCEC / MWAN Compliance",
        prompt: "Do you require MWAN/NCEC Green Manifests & Destruction Certificate, and is disposal mandated at Bee'ah or EDCO?",
        options: [
          "MWAN / NCEC Manifest & Certificate of Destruction Required",
          "Mandated Facility: Bee'ah (Jubail / Eastern)",
          "Mandated Facility: EDCO (Dammam / Jubail)",
          "Mandated Facility: SEPCO (Yanbu / Western)",
          "FFHAT to Propose Licensed Treatment Facility"
        ]
      }
    ]
  },
  {
    id: "cat_09_sewage_vacuum",
    name: "CAT-09: Sewage & Vacuum Tanker Services (FFHAT)",
    hint: "Sewage & Vacuum Tanker (Per Ton / m³ / Shift): Confirm septic tank capacity, tanker size, hose reach & frequency.",
    questions: [
      {
        id: "cat09_q1",
        title: "Service Mode & Tanker Capacity",
        tag: "Per Trip / m³ / Shift",
        prompt: "Do you need per-trip sewage removal from septic tanks, or dedicated vacuum tanker rental per shift/month?",
        options: [
          "Sewage Removal – Per Trip / Per m³",
          "Dedicated Vacuum Tanker Rental (Per Shift / Monthly)",
          "Tanker Size: 10 m³ – 15 m³ Vacuum Tanker",
          "Tanker Size: 20 m³ – 32 m³ Heavy Vacuum Tanker",
          "High-Power Super Sucker (Thick Sludge / Deep Pit)"
        ]
      },
      {
        id: "cat09_q2",
        title: "Pickup Frequency & Estimated Volume",
        tag: "Schedule & Fleet",
        prompt: "How often does the holding/septic tank fill up, and what is the estimated daily/weekly volume?",
        options: [
          "Frequency: Daily Scheduled Pumping",
          "Frequency: 2–3 Times / Week",
          "Frequency: Weekly",
          "Frequency: Emergency / On-Call Desludging",
          "Night-Time / Off-Peak Pumping Required"
        ]
      },
      {
        id: "cat09_q3",
        title: "Site Access, Hose Length & STP Disposal",
        tag: "Operational Readiness",
        prompt: "Can the tanker park right beside the tank (hose length needed), and do you need STP disposal receipts?",
        options: [
          "Direct Truck Access (< 15m Hose Length)",
          "Extended Suction Hose Required (20m–50m+)",
          "Municipal / RCJY STP Disposal Manifest Required",
          "Aramco / SABIC Gate Pass Needed for Driver & Tanker"
        ]
      }
    ]
  },
  {
    id: "cat_10_water_supply",
    name: "CAT-10: Water Supply (FFHAT)",
    hint: "Water Supply (Per Trip / m³): Confirm potable vs utility sweet water, tanker capacity, delivery schedule & storage tank.",
    questions: [
      {
        id: "cat10_q1",
        title: "Water Grade & Quality Standard",
        tag: "Water Spec",
        prompt: "Do you require certified drinking/potable sweet water (camp use) or raw/utility water (construction/dust/jetting)?",
        options: [
          "Certified Potable / Sweet Water (Camp & Ablution Use)",
          "Desalinated / Low-TDS Industrial Process Water",
          "Raw / Utility Water (Dust Suppression / Compaction / Hydrotesting)",
          "Lab Water Quality / Chlorine Test Certificate Required"
        ]
      },
      {
        id: "cat10_q2",
        title: "Tanker Size & Daily Volume",
        tag: "Per Trip / m³ Rate",
        prompt: "What tanker capacity fits your site (10 m³, 20 m³, 32 m³), and how many trips per day/week?",
        options: [
          "Tanker: 10 m³ – 15 m³ (Compact Site Access)",
          "Tanker: 20 m³ – 25 m³ Standard Tanker",
          "Tanker: 32 m³ Bulk Sweet Water Tanker",
          "Schedule: Daily Continuous Delivery",
          "Schedule: 2–3 Trips / Week",
          "Schedule: On-Call Per Trip"
        ]
      },
      {
        id: "cat10_q3",
        title: "Offloading Setup & Pump Requirement",
        tag: "Site Delivery",
        prompt: "Does the tanker need a high-pressure transfer pump to fill overhead tanks, or gravity discharge?",
        options: [
          "Tanker Transfer Pump Required (Overhead / Elevated Tank)",
          "Ground-Level Storage Tank (Standard Discharge)",
          "Extended Delivery Hose Required (> 20m)",
          "24/7 or Night Delivery Window Required"
        ]
      }
    ]
  },
  {
    id: "cat_11_transport_mobilization",
    name: "CAT-11: Transportation & Mobilization (FACEC / FFHAT)",
    hint: "Transport & Mobilization (Per Trip / Hour): Confirm cargo type (cabins/toilets/machinery), trailer type, origin-destination & lifting.",
    questions: [
      {
        id: "cat11_q1",
        title: "Cargo Type & Transport Scope",
        tag: "Per Trip / Hourly",
        prompt: "What are we mobilizing/hauling (portable cabins, toilets, heavy machinery, steel, or general project cargo)?",
        options: [
          "Portable Cabin Mobilization / De-mobilization",
          "Portable Toilet Mobilization / De-mobilization",
          "Heavy Equipment / Machinery Lowbed Haulage",
          "Steel / Pipe / Construction Material Flatbed Haulage",
          "Hourly Site-to-Site Trailer Haulage"
        ]
      },
      {
        id: "cat11_q2",
        title: "Trailer / Truck Type Required",
        tag: "Fleet Dispatch",
        prompt: "Which trailer configuration is required (flatbed, lowbed, boom truck/HIAB, or extendable)?",
        options: [
          "12m / 13.5m Flatbed Trailer",
          "Heavy Lowbed Trailer (Machinery / Oversize)",
          "Boom Truck / HIAB (Self-Loading & Offloading)",
          "Dyna / Light 3T–7T Cargo Truck"
        ]
      },
      {
        id: "cat11_q3",
        title: "Route, Lifting & Road Permits",
        tag: "Origin → Destination",
        prompt: "Is this local (Jubail/Dammam) or long-haul (Jafurah/Yanbu/Riyadh/NEOM), and is crane lifting included?",
        options: [
          "Local Move (Within Jubail / Dammam / Khobar)",
          "Regional / Remote Move (Jafurah / Haradh / Ras Al-Khair)",
          "Long-Haul Inter-City (Riyadh / Yanbu / NEOM)",
          "Include Crane Loading & Offloading Both Ends",
          "Oversize / Police Escort Permit Required"
        ]
      }
    ]
  }
];

export function parseDiscoveryPlaybooks(rawValue: string | null | undefined): DiscoveryDivision[] {
  if (!rawValue) return DEFAULT_DISCOVERY_DIVISIONS;
  try {
    const parsed = typeof rawValue === "string" ? JSON.parse(rawValue) : rawValue;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to defaults if malformed
  }
  return DEFAULT_DISCOVERY_DIVISIONS;
}

export function useDiscoveryPlaybooks() {
  return useQuery<DiscoveryDivision[]>({
    queryKey: ["discoveryPlaybooks"],
    queryFn: async () => {
      try {
        const res = await apiClient.get(`/api/v1/workspace/settings/${DISCOVERY_SETTING_KEY}`);
        return parseDiscoveryPlaybooks(res.data?.value);
      } catch {
        return DEFAULT_DISCOVERY_DIVISIONS;
      }
    },
    staleTime: 60 * 1000
  });
}
