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
    hint: "Portable Cabins (Per SQM / Unit): Confirm cabin type, built-up SQM, Split AC 1.5T qty, modification works & mobilization.",
    questions: [
      {
        id: "cat01_q1",
        title: "Cabin Type & Work Scope",
        tag: "Exact Catalogue Item",
        prompt: "Are you purchasing a new office/accommodation cabin, a special-purpose electrical unit, or modifying an existing cabin?",
        options: [
          "Portable Cabin Office / Accommodation – Sale (Per SQM)",
          "Special Purpose / Electrical Unit Cabin – Sale (Per Unit)",
          "Cabin Modification – Door Relocation & Gypsum Board Works",
          "Add-On: Split AC 1.5 Ton with Installation"
        ]
      },
      {
        id: "cat01_q2",
        title: "Dimensions, Built-Up Area (SQM) & Quantity",
        tag: "SQM Pricing",
        prompt: "What are the cabin dimensions (e.g. 12×3m = 36 SQM, 6×3m = 18 SQM) and total number of units?",
        options: [
          "Size: 12m × 3m (36 SQM Standard Office)",
          "Size: 6m × 3m (18 SQM Compact Cabin)",
          "Size: Custom / Joined Multi-Cabin Complex",
          "Quantity: 1 to 3 Units",
          "Quantity: 4 to 10 Units",
          "Quantity: 10+ Units Project Batch"
        ]
      },
      {
        id: "cat01_q3",
        title: "AC, Electrical & Interior Fit-Out",
        tag: "Accessories & Spec",
        prompt: "How many 1.5T Split ACs per cabin, and do you need partitions, pantry/washroom, or Aramco/SABIC fire-rated spec?",
        options: [
          "1× Split AC 1.5 Ton per Cabin",
          "2× Split AC 1.5 Ton per Cabin",
          "Internal Partitions / Executive Restroom / Pantry",
          "Standard Commercial Spec (Sandwich Panel + Vinyl)",
          "Aramco / SABIC Fire-Rated Spec Required"
        ]
      },
      {
        id: "cat01_q4",
        title: "Delivery, Crane Offloading & Timeline",
        tag: "CAT-11 Mob + Timeline",
        prompt: "Should we include cabin mobilization to site, is the pad ready, and when is delivery needed?",
        options: [
          "Include Cabin Mobilization to Site (Per Trip)",
          "Client Pickup / Handles Offloading at Site",
          "Urgent Delivery (< 1 Week)",
          "Scheduled Delivery (2–4 Weeks)",
          "PO Ready / Immediate Approval",
          "Budgetary / Tender Stage Quote"
        ]
      }
    ]
  },
  {
    id: "cat_02_portable_toilets_sale",
    name: "CAT-02: Portable Toilets – Sale (FACEC)",
    hint: "Portable Toilets Sale (1.2×1.8×3m on wheels, single occupancy): Confirm quantity, fixture spec, delivery & timeline.",
    questions: [
      {
        id: "cat02_q1",
        title: "Unit Specification & Quantity",
        tag: "Per Unit Sale",
        prompt: "How many mobile single-occupancy toilets (1.2 × 1.8 × 3m on wheels) do you need, and Western or Eastern fixture?",
        options: [
          "Mobile Toilet (1.2 × 1.8 × 3m, On Wheels, Single Occupancy)",
          "Fixture: Western Seat",
          "Fixture: Eastern / Squat",
          "Quantity: 1 to 5 Units",
          "Quantity: 6 to 15 Units",
          "Quantity: 15+ Units Bulk Order"
        ]
      },
      {
        id: "cat02_q2",
        title: "Water/Waste Tank & Accessories",
        tag: "Technical Spec",
        prompt: "Do you need standard onboard fresh/septic tanks, exhaust fan/lighting, or direct sewer hookup?",
        options: [
          "Integrated Fresh Water & Septic Holding Tanks",
          "Direct Site Plumbing / Sewer Hookup",
          "Include Exhaust Fan, LED Light & Washbasin",
          "Heavy-Duty Industrial / Aramco Site Grade"
        ]
      },
      {
        id: "cat02_q3",
        title: "Delivery, Mobilization & Decision Timeline",
        tag: "Logistics & PO",
        prompt: "Should we quote site mobilization per trip or client yard pickup, and how soon do you need delivery?",
        options: [
          "Include Transportation / Mobilization to Site",
          "Client Pickup from FACEC Yard",
          "Urgent Delivery (< 48 Hours)",
          "Standard Lead Time (3–7 Days)",
          "PO Ready / Ready to Order"
        ]
      }
    ]
  },
  {
    id: "cat_03_portable_toilets_rental",
    name: "CAT-03: Portable Toilets – Rental & Service (FFHAT)",
    hint: "4ft Portable Toilet Rental (Monthly Rent + Sewage Removal + 300L Water Fill): Confirm qty, months, service frequency & mob/demob.",
    questions: [
      {
        id: "cat03_q1",
        title: "4ft Toilet Quantity & Rental Duration",
        tag: "Monthly Rent",
        prompt: "How many 4-feet portable toilets do you need, and for how many months?",
        options: [
          "4 Feet Portable Toilet – Monthly Rent",
          "Quantity: 1 to 5 Units",
          "Quantity: 6 to 15 Units",
          "Quantity: 15+ Units Site Deployment",
          "Duration: 1 to 3 Months",
          "Duration: 3 to 12+ Months"
        ]
      },
      {
        id: "cat03_q2",
        title: "Sewage Removal & 300L Water Refill Frequency",
        tag: "Per-Service Add-Ons",
        prompt: "How often do you need septic tank sewage removal and 300L freshwater refilling?",
        options: [
          "Include Sewage Removal from 4ft Septic Tank",
          "Include 300L Fresh Water Tank Refill",
          "Service Cadence: Daily (High Headcount)",
          "Service Cadence: 3 Times / Week",
          "Service Cadence: Weekly",
          "Service Cadence: On-Call / Per Service"
        ]
      },
      {
        id: "cat03_q3",
        title: "Mob / Demob & Site Access",
        tag: "CAT-11 Mob/Demob",
        prompt: "Should we include both mobilization & de-mobilization per trip, and does the service truck need plant gate passes?",
        options: [
          "Include Mobilization + De-Mobilization to Site",
          "Single Cluster Placement on Site",
          "Multiple Spread-Out Zones on Site",
          "Service Truck Requires Aramco / SABIC Gate Pass"
        ]
      }
    ]
  },
  {
    id: "cat_04_equipment_rental",
    name: "CAT-04: Equipment & Vehicle Rental (FACEC / FFHAT)",
    hint: "Equipment Rental (Min 260 hrs/month day shift, or 2-week Pump LS): Confirm machine type, TUV/Aramco certs, fuel & duration.",
    questions: [
      {
        id: "cat04_q1",
        title: "Exact Machine / Truck / Pump Needed",
        tag: "Fleet Catalogue",
        prompt: "Which equipment or vehicle from our fleet do you need?",
        options: [
          "Skid Loader with TUV Operator (Monthly)",
          "Excavator with TUV Operator (Monthly)",
          "10 Ton Boom Truck with TUV Operator (Monthly)",
          "Wheel Loader with TUV Operator (Monthly)",
          "16 M³ Dump Truck with Driver (Monthly)",
          "Diesel Centrifugal Pump 100 m³/hr + 100m×2\" Hoses (2-Week LS)"
        ]
      },
      {
        id: "cat04_q2",
        title: "Rental Duration & Minimum Hours (260 hrs/mo)",
        tag: "Commercial Rule",
        prompt: "What is the expected rental duration, and does our standard 260 hrs/month day shift fit your schedule?",
        options: [
          "Standard Monthly: Min 260 hrs/month (Day Shift)",
          "24/7 Continuous Double Shift (2 Operators)",
          "Pump Lump Sum: 2 Weeks Minimum",
          "Duration: 1 to 3 Months",
          "Duration: 3 to 12+ Months"
        ]
      },
      {
        id: "cat04_q3",
        title: "Operator Certification & Gate Stickers",
        tag: "Gate Compliance",
        prompt: "Is TUV certification sufficient, or do you also require Saudi Aramco / SABIC / RCJY operator & machine stickers?",
        options: [
          "TUV Certified Operator & Machine (Standard)",
          "Saudi Aramco Certified Operator & Machine Sticker",
          "SABIC / RCJY Plant Security Induction Required",
          "Standard Commercial Civil Site Access"
        ]
      },
      {
        id: "cat04_q4",
        title: "Fuel, Standby & Mobilization Terms",
        tag: "Rate Basis",
        prompt: "Will client supply diesel fuel on site, or should we quote Wet Rate (fuel + maintenance included)?",
        options: [
          "Wet Rate (Operator + Fuel + Maintenance Included)",
          "Operator Included – Client Supplies Diesel Fuel",
          "Include Lowbed Mobilization & De-Mobilization",
          "Immediate Mobilization (< 48 Hours)"
        ]
      }
    ]
  },
  {
    id: "cat_05_fabrication_industrial",
    name: "CAT-05: Fabrication & Industrial Works (FACEC)",
    hint: "Fabrication Works (Per Ton on actual total tonnage): Confirm cutting/welding scope, tonnage, material supply & drawings.",
    questions: [
      {
        id: "cat05_q1",
        title: "Fabrication Scope & Type",
        tag: "Per Ton Basis",
        prompt: "Is this steel cutting & washer welding in our yard, or custom structural/pipe support fabrication?",
        options: [
          "Steel Cutting & Washer Welding (Yard – Per Ton)",
          "Structural Steel / Platforms / Handrails",
          "Pipe Supports, Skids & Industrial Frames",
          "On-Site Welding & Modification Works"
        ]
      },
      {
        id: "cat05_q2",
        title: "Estimated Tonnage & Raw Material Supply",
        tag: "Commercial Basis",
        prompt: "What is the estimated total tonnage (rate applies on actual total tonnage), and who supplies the raw steel?",
        options: [
          "Estimated Tonnage: < 5 Tons",
          "Estimated Tonnage: 5 to 25 Tons",
          "Estimated Tonnage: 25+ Tons",
          "Raw Steel Free-Issued by Client (Fabrication Only)",
          "Turnkey Steel Supply + Fabrication by FACEC"
        ]
      },
      {
        id: "cat05_q3",
        title: "Drawings, Inspection & Delivery",
        tag: "QA/QC & Timeline",
        prompt: "Do you have IFC drawings/BOQ ready, and do you require NDT testing, sandblasting, or painting?",
        options: [
          "IFC Drawings / BOQ Ready to Share",
          "WPS / Certified Welder Dossier Required",
          "NDT Inspection (UT / RT / MPI) Required",
          "Sandblasting + Epoxy Painting / Galvanizing",
          "Include Delivery to Project Site"
        ]
      }
    ]
  },
  {
    id: "cat_06_camp_accommodation",
    name: "CAT-06: Camp Accommodation & Catering (FACEC / FTC)",
    hint: "Camp & Catering (Per PAX/Day, Jafurah Camp): Confirm room tier (6×1, 4×1, 2×1, 1×1), 2 vs 3 meals (Friday), food packs & PAX count.",
    questions: [
      {
        id: "cat06_q1",
        title: "Room Category & Occupancy Tier",
        tag: "Exact Camp Tier",
        prompt: "Which room categories do you need (Labor 6×1 or 4×1, Junior 2×1 or 1×1, Senior 1×1)?",
        options: [
          "Labor Category: 6×1 Shared Room (Per PAX/Day)",
          "Labor Category: 4×1 Shared Room (Per PAX/Day)",
          "Junior Category: 2×1 Shared Room (Per PAX/Day)",
          "Junior Category: 1×1 Single Room (Per Room/Day)",
          "Senior Category: 1×1 Single Room (Per PAX)"
        ]
      },
      {
        id: "cat06_q2",
        title: "Total PAX Headcount & Check-In Duration",
        tag: "Volume & Term",
        prompt: "How many personnel (PAX) are checking in, what is the check-in date, and for how many months?",
        options: [
          "Headcount: 10 to 50 PAX",
          "Headcount: 50 to 150 PAX",
          "Headcount: 150+ PAX Large Mobilization",
          "Duration: Short-Term Shutdown (1–3 Months)",
          "Duration: Long-Term Contract (6–24 Months)"
        ]
      },
      {
        id: "cat06_q3",
        title: "Meal Plan (Sat–Thu vs Friday) & Food Packaging",
        tag: "Catering & Add-Ons",
        prompt: "Do you need our standard 2 meals (Sat–Thu) + 3 meals (Friday), packed lunch boxes (per pack), and specific nationality menus?",
        options: [
          "Standard Meal Plan: 2 Meals (Sat–Thu) + 3 Meals (Friday)",
          "Include Food Packaging Charge (Takeaway / Site Lunch Packs)",
          "Accommodation Only (No Catering)",
          "Multi-National Menu (Asian / Arabic / Western)"
        ]
      },
      {
        id: "cat06_q4",
        title: "Camp Location & Billing Terms",
        tag: "Jafurah / Commercial",
        prompt: "Is this for Jafurah Camp, and how will occupancy be billed (actual daily headcount vs fixed block)?",
        options: [
          "Location: Jafurah Camp Facility",
          "Billing: Fixed Monthly Reserved Bed Block",
          "Billing: Actual Daily PAX Occupancy Sheet",
          "Immediate Check-In (< 1 Week)"
        ]
      }
    ]
  },
  {
    id: "cat_07_waste_general",
    name: "CAT-07: Waste Management – General / Non-Hazardous (FFHAT)",
    hint: "General Waste (Monthly Bucket Rent + Per Trip): Confirm 10-Yard Skip vs 16/20-Yard Hook Loader, General vs Construction waste & frequency.",
    questions: [
      {
        id: "cat07_q1",
        title: "Skip / Hook-Loader Bucket Size & Quantity",
        tag: "Monthly Container Rent",
        prompt: "Which container size fits your site (10-Yard Skip, 16-Yard Hook Loader, or 20-Yard Hook Loader) and how many?",
        options: [
          "10 Yard Skip Bucket – Monthly Rent",
          "16 Yard Hook Loader Bucket – Monthly Rent",
          "20 Yard Hook Loader Bucket – Monthly Rent",
          "Quantity: 1 to 3 Containers",
          "Quantity: 4 to 10+ Containers"
        ]
      },
      {
        id: "cat07_q2",
        title: "Non-Hazardous Waste Type",
        tag: "General vs Construction",
        prompt: "Is the waste general municipal/camp waste, or heavier construction & demolition debris?",
        options: [
          "General Non-Hazardous Waste (Camp / Office / Packaging)",
          "Non-Hazardous Construction & Demolition Waste",
          "Mixed General + Construction (Separate Buckets Recommended)"
        ]
      },
      {
        id: "cat07_q3",
        title: "Pickup Frequency & Disposal Documentation",
        tag: "Per-Trip Billing",
        prompt: "How many trips per week/month do you expect, and do you need weighbridge/municipality disposal receipts?",
        options: [
          "Pickup: Daily Swap",
          "Pickup: 2 to 3 Trips / Week",
          "Pickup: Weekly Scheduled Swap",
          "Pickup: On-Call Per Trip",
          "Municipality Disposal Receipt / Weighbridge Slip Required"
        ]
      }
    ]
  },
  {
    id: "cat_08_waste_hazardous",
    name: "CAT-08: Waste Management – Hazardous (FFHAT)",
    hint: "Hazardous Waste (MWAN Licensed — Segregated Only, 2 waste types CANNOT share a trip): Confirm exact stream, container, min qty & MWAN manifest.",
    questions: [
      {
        id: "cat08_q1",
        title: "Hazardous Waste Stream & Minimum Billing",
        tag: "MWAN Treatment Class",
        prompt: "Which exact hazardous waste stream(s) are being disposed? (Note: MWAN mandates segregated trips — 2 waste types cannot share a trip.)",
        options: [
          "Pest Control / Maintenance Chemical Cans (Min 1 Ton / Trip)",
          "Used HVAC Filters – MWAN Facility (Min 1 Ton / Trip)",
          "Empty Paint Cans – MWAN Facility (Min 10 M³ / Trip)",
          "E-Waste – MWAN Facility (Min 100 Kg / Trip)",
          "Hydrocarbon / Oily Sludge / Contaminated Soil / PPE"
        ]
      },
      {
        id: "cat08_q2",
        title: "Hazardous Container & MWAN-Licensed Transport",
        tag: "Container + Trip Rate",
        prompt: "Do you need a 10-Yard Hazardous Skip or 20-Yard Hazardous Hook Loader placed on site, plus MWAN-licensed transport?",
        options: [
          "10 Yard Skip Bucket (Hazardous Class) + MWAN Transport",
          "20 Yard Hook Loader Bucket (Hazardous Class) + MWAN Transport",
          "Packed in Client 55-Gallon Drums / 1,000L IBCs (Transport Only)",
          "Confirmed: Waste Is Segregated (1 Waste Type per Trip)"
        ]
      },
      {
        id: "cat08_q3",
        title: "MSDS / Lab Analysis & Estimated Volume",
        tag: "Gate & Facility Approval",
        prompt: "Do you have the MSDS/waste manifest ready, and what is the estimated quantity (tons, m³, or kg)?",
        options: [
          "MSDS / Waste Profile Sheet Available",
          "Volume: Meets Single-Trip Minimum",
          "Volume: Multi-Trip Batch Clearance",
          "Recurring Monthly / Annual HazMat Contract"
        ]
      },
      {
        id: "cat08_q4",
        title: "MWAN / NCEC Manifest & Destruction Certificate",
        tag: "Compliance",
        prompt: "Do you require official MWAN/NCEC Green Manifests & Certificate of Destruction, and is a specific facility mandated?",
        options: [
          "MWAN / NCEC Manifest & Certificate of Destruction Required",
          "Mandated Facility: Bee'ah",
          "Mandated Facility: EDCO",
          "FFHAT to Use Approved MWAN Treatment Facility"
        ]
      }
    ]
  },
  {
    id: "cat_09_sewage_vacuum",
    name: "CAT-09: Sewage & Vacuum Tanker Services (FFHAT)",
    hint: "Sewage & Vacuum Tanker (30,000L min 26,000L road limit / 20,000L 24-hr shift w/ 2 drivers): Confirm service mode, frequency & hose reach.",
    questions: [
      {
        id: "cat09_q1",
        title: "Service Mode & Tanker Capacity",
        tag: "Exact Tanker Basis",
        prompt: "Do you need per-trip/per-m³ septic tank sewage removal (30k/26k L tanker), or a dedicated 20,000 L tanker on 24-hr daily shift?",
        options: [
          "30,000 L Vacuum Tanker – Underground Septic Removal (Min 26,000 L/Trip)",
          "26,000 L Vacuum Tanker – Collection & Disposal (Per M³)",
          "20,000 L Vacuum Tanker – Daily Rental (24-Hr Shift, 2 Drivers)"
        ]
      },
      {
        id: "cat09_q2",
        title: "Pumping Schedule & Volume",
        tag: "Trip Cadence",
        prompt: "How frequently does the septic tank need pumping, and do you need night/off-peak servicing?",
        options: [
          "Daily Scheduled Pumping",
          "2 to 3 Trips / Week",
          "Weekly Scheduled Pumping",
          "Emergency / On-Call Desludging",
          "Night-Shift / 24-Hr Access Required"
        ]
      },
      {
        id: "cat09_q3",
        title: "Site Access, Hose Length & STP Receipts",
        tag: "Operational Readiness",
        prompt: "Can the 30,000 L tanker park within 15m of the septic tank, and do you require approved STP disposal manifests?",
        options: [
          "Direct Tanker Access (< 15m Suction Hose)",
          "Extended Suction Hose Needed (20m–50m+)",
          "Approved Facility / STP Disposal Manifest Required",
          "Driver & Tanker Need Aramco / SABIC Gate Pass"
        ]
      }
    ]
  },
  {
    id: "cat_10_water_supply",
    name: "CAT-10: Water Supply (FFHAT)",
    hint: "Potable / Sweet Water Supply (Max 26 m³ road limit, 30 min discharge wait): Confirm tanker size (12/20/26 m³), trips/day & pump need.",
    questions: [
      {
        id: "cat10_q1",
        title: "Tanker Size & Billing Basis",
        tag: "Exact Tanker Tier",
        prompt: "Which tanker size fits your site access & tank volume (12 m³, 20,000 L, or 26 m³ max road-limit tanker)?",
        options: [
          "Potable Water – 26 M³ per Trip (30 M³ Tanker, Max Road Limit)",
          "Potable Water – 20,000 L per Trip",
          "Potable Water – 12 M³ per Trip (Tight Site Access)",
          "Sweet Water Supply – Per M³ (26,000 L Tanker)"
        ]
      },
      {
        id: "cat10_q2",
        title: "Water Grade & Quality Certificate",
        tag: "Spec & Compliance",
        prompt: "Is this certified potable/sweet water for camp drinking & ablution, and do you need lab/chlorine test certificates?",
        options: [
          "Certified Potable / Sweet Water (Camp & Kitchen Use)",
          "Lab Water Quality / Chlorine Test Certificate Required",
          "Utility / Construction Water (Hydrotest / Dust / Compaction)"
        ]
      },
      {
        id: "cat10_q3",
        title: "Delivery Schedule, Discharge Wait & Pump",
        tag: "30-Min Wait Rule",
        prompt: "How many trips per day/week, can offloading finish within our 30-min wait allowance, and do you need a tanker transfer pump?",
        options: [
          "Schedule: Daily Continuous Supply",
          "Schedule: 2 to 3 Trips / Week",
          "Schedule: On-Call Per Trip",
          "Discharge Within 30-Min Wait Allowance Confirmed",
          "Tanker Transfer Pump Needed (Elevated / Overhead Tank)"
        ]
      }
    ]
  },
  {
    id: "cat_11_transport_mobilization",
    name: "CAT-11: Transportation & Mobilization (FACEC / FFHAT)",
    hint: "Transport & Mobilization (Flatbed Hourly: min 8 trips/mob, request 2 days ahead): Confirm cargo, trailer type, origin-destination & crane.",
    questions: [
      {
        id: "cat11_q1",
        title: "Cargo & Mobilization Service Type",
        tag: "Exact Catalogue Item",
        prompt: "Are we mobilizing portable cabins, mobilizing/de-mobilizing portable toilets, or providing hourly flatbed haulage?",
        options: [
          "Mobilization of Portable Cabins to Site (Per Trip)",
          "Mobilization of Portable Toilet to Site (Per Trip)",
          "De-Mobilization of Portable Toilet from Site (Per Trip)",
          "Flat Bed Trailer – Hourly Internal Site Haulage (Min 8 Trips, 2 Days Notice)"
        ]
      },
      {
        id: "cat11_q2",
        title: "Trailer / Lifting Configuration",
        tag: "Fleet & Crane",
        prompt: "Will client load/offload with their own crane, or do we need to dispatch a boom truck / crane for lifting?",
        options: [
          "12m / 13.5m Flatbed Trailer (Client Loads & Offloads)",
          "Boom Truck / HIAB (Self-Loading & Offloading)",
          "Heavy Lowbed Trailer (Equipment / Oversize)",
          "Include Mobile Crane Support at Site"
        ]
      },
      {
        id: "cat11_q3",
        title: "Route, Notice Window & Gate Access",
        tag: "2-Day Notice Rule",
        prompt: "What is the pickup-to-drop route, and can requests be scheduled at least 2 days ahead?",
        options: [
          "Within Site / Local Move (Jubail / Dammam / Khobar)",
          "Regional Move (Jafurah / Haradh / Ras Al-Khair)",
          "Long-Haul Inter-City (Riyadh / Yanbu / NEOM)",
          "2-Day Advance Notice Confirmed",
          "Urgent Same-Day / Next-Day Dispatch Requested"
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
