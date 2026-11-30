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
    id: "industrial_hydrojetting",
    name: "Industrial Services & High-Pressure Hydrojetting (40,000 PSI)",
    hint: "Hydrojetting: Confirm line diameter, scale hardness & water point (40k PSI certified lance).",
    questions: [
      {
        id: "hydro_q1",
        title: "Target Asset & Fouling Hardness",
        tag: "Determines PSI & Pump",
        prompt: "What asset are we jetting, and what is the fouling material (polymer coke vs scale)?",
        options: [
          "Asset: Shell & Tube Exchanger",
          "Asset: Process Piping / Headers",
          "Asset: Storage Tank Shell",
          "Asset: Boiler / Economizer Tubes",
          "Fouling: Baked Coke / Polymer (Mandates 40,000 PSI UHP)",
          "Fouling: Hard Mineral Scale (25k–35k PSI)",
          "Fouling: Soft Sludge / Wax (15k PSI)"
        ]
      },
      {
        id: "hydro_q2",
        title: "Line Diameter & Lance System Tooling",
        tag: "Nozzle Metallurgy",
        prompt: "What is internal pipe/tube ID, and do we need automated 2-lance / 3-lance indexers?",
        options: [
          "Exchanger Tubes: 1/2\" to 1\" ID",
          "Process Pipe: 2\" to 6\" ID",
          "Main Header: 8\" to 24\" ID",
          "Tooling: Automated 2/3-Lance Indexer",
          "Tooling: Rigid Lance Machine",
          "Tooling: Flexible High-Pressure Hose"
        ]
      },
      {
        id: "hydro_q3",
        title: "Site Water Supply (Utility Point)",
        tag: "Stops Idle Charges",
        prompt: "Is continuous fresh water available within 50m, or must we mobilize water tanker shuttles?",
        options: [
          "Continuous Fresh Water Supply Available on Site (< 50m)",
          "Contractor Water Tanker Shuttle Required (Supplied by Us)",
          "Closed-Loop Effluent Recycling Filter Required"
        ]
      },
      {
        id: "hydro_q4",
        title: "Effluent Washout & Vacuum Evacuation",
        tag: "Waste Containment",
        prompt: "Can washout water drain into plant trench, or is a Super Sucker vacuum truck needed in tandem?",
        options: [
          "Washout Drains into Plant Effluent Trench",
          "Super Sucker Tandem Evacuation Required (Concurrent Vacuum)",
          "Poly Containment Berm Required"
        ]
      }
    ]
  },
  {
    id: "wms_waste_management",
    name: "Waste Management Solutions (WMS - NCEC HazMat & Recycling)",
    hint: "WMS Sludge: Confirm waste classification (Hazardous/RCJY) & NCEC manifest.",
    questions: [
      {
        id: "wms_q1",
        title: "Physical State & Storage Containment",
        tag: "Vehicle Selection",
        prompt: "Is waste pumpable liquid, thick sludge, or solid cake? In sumps, IBCs, or drums?",
        options: [
          "State: Pumpable Liquid / Slurry",
          "State: Viscous Heavy Sludge",
          "State: Dry Solid / Centrifuge Cake",
          "Storage: Underground Sump / Concrete Pit",
          "Storage: 1,000L Intermediate Bulk Containers (IBC)",
          "Storage: 55-Gallon UN Steel Drums"
        ]
      },
      {
        id: "wms_q2",
        title: "Hazard Classification & MSDS Lab Report",
        tag: "Mandatory Gate Pass",
        prompt: "Do you have an MSDS or lab assay? Is it hydrocarbon, acidic/caustic, or toxic H2S?",
        options: [
          "MSDS / Certified Lab Assay Available",
          "Hazard: Hydrocarbon / Heavy Oily Sludge",
          "Hazard: Acidic / Caustic Corrosive Waste",
          "Hazard: High H2S / Toxic Volatiles Present",
          "Non-Hazardous Industrial Waste"
        ]
      },
      {
        id: "wms_q3",
        title: "Total Volume & Removal Frequency",
        tag: "Fleet Logistics",
        prompt: "What is total quantity (m³ or tons), and is it a 1-time emergency or recurring hauling?",
        options: [
          "Volume: 10 to 50 m³",
          "Volume: 50 to 200 m³",
          "Volume: 200+ m³ Large Batch Project",
          "Cadence: One-Time Rapid Clearance (< 48h)",
          "Cadence: Recurring Scheduled Hauling Contract"
        ]
      },
      {
        id: "wms_q4",
        title: "Disposal Facility & Destruction Certificate",
        tag: "NCEC Compliance",
        prompt: "Do you require certified NCEC Green Manifests, and is disposal mandated at Bee'ah or EDCO?",
        options: [
          "NCEC Green Manifest & Certificate of Destruction Required",
          "Mandated Facility: Bee'ah Jubail",
          "Mandated Facility: EDCO Dammam/Jubail",
          "Mandated Facility: SEPCO Yanbu / Western Province"
        ]
      }
    ]
  },
  {
    id: "heavy_equipment",
    name: "Heavy & Light Equipment Rental (Cranes, Super Suckers, Rig Fleet)",
    hint: "Heavy Equipment: Confirm load tonnage chart, boom radius & Aramco/TUV operator certs.",
    questions: [
      {
        id: "equip_q1",
        title: "Single Lift Weight & Working Radius",
        tag: "Load Chart Sizing",
        prompt: "What is max single lift weight (tons) AND working radius (meters from crane center)?",
        options: [
          "Single Lift Weight: < 15 Metric Tons",
          "Single Lift Weight: 15 to 45 Metric Tons",
          "Single Lift Weight: 50 to 100+ Metric Tons",
          "Working Radius: < 12m from Center Pin",
          "Working Radius: 15 to 30 Meters",
          "Boom Tip Height: 20 to 50+ Meters"
        ]
      },
      {
        id: "equip_q2",
        title: "Third-Party Inspection & Operator Badging",
        tag: "Gate Rejection Risk",
        prompt: "Does machine and operator require Aramco-approved cards, TUV, or SABIC plant stickers?",
        options: [
          "Saudi Aramco Certified Operator & Machine Sticker",
          "TUV Third-Party Certified & Valid Sticker",
          "SABIC Plant Security Entry Induction Badge",
          "Standard Commercial Civil Contractor Induction"
        ]
      },
      {
        id: "equip_q3",
        title: "Ground Compaction & Outrigger Pad Area",
        tag: "Civil Ground Safety",
        prompt: "Is ground paved concrete/asphalt, or uncompacted desert soil requiring steel outrigger mats?",
        options: [
          "Setup Ground: Paved Concrete / Heavy Asphalt",
          "Setup Ground: Uncompacted Soil (Steel Spreader Mats Required)",
          "Overhead Power Line / Underground Utility Clearance Confirmed"
        ]
      },
      {
        id: "equip_q4",
        title: "Rental Terms & Operating Shift Schedule",
        tag: "Commercial Rate Basis",
        prompt: "Is rate 'Wet' (operator + fuel included) or 'Dry', and is it single shift vs 24/7 continuous?",
        options: [
          "Wet Rate (Certified Operator + Fuel + Maintenance Included)",
          "Dry Rate (Bare Equipment Only - Client Supplies Fuel & Driver)",
          "Shift: Single Shift (10 Hours / Day)",
          "Shift: 24/7 Continuous Double Shift"
        ]
      }
    ]
  },
  {
    id: "tcf_modular_camp",
    name: "Temporary Construction Facilities (TCF & Modular Units)",
    hint: "Modular / TCF: Confirm workforce headcount & sewage pumping schedule.",
    questions: [
      {
        id: "tcf_q1",
        title: "Unit Type & Floor Plan Configuration",
        tag: "Civil Blueprint",
        prompt: "What specific modular layout is needed (12x3m office, ensuite executive, ablution block, guard house)?",
        options: [
          "Layout: 12m x 3m Open Workstation Office",
          "Layout: Executive Site Cabin with Ensuite Restroom",
          "Layout: 40-Man Ablution / Restroom Block",
          "Layout: Workforce Dining Mess Hall & Kitchen",
          "Layout: Security Guard House & Gate Office"
        ]
      },
      {
        id: "tcf_q2",
        title: "Power Generation & Electrical Distribution",
        tag: "HVAC & Generator",
        prompt: "Is grid power available at boundary, or do we provide a diesel generator + fuel tanker package?",
        options: [
          "Dedicated Diesel Generator + Fuel Tanker Service Required",
          "Synchronized Generator Package with Main DB Distribution",
          "Grid Power Hookup Available at Site Boundary"
        ]
      },
      {
        id: "tcf_q3",
        title: "Potable Water & Sewage Servicing Cycle",
        tag: "Recurring Service",
        prompt: "Do you require external water booster tanks & sewage holding tanks with scheduled vacuum pumping?",
        options: [
          "Potable Water Booster Tank + Scheduled Refill Service",
          "Underground Sewage Holding Tank + Scheduled Vacuum Pumping",
          "Client Self-Manages Utilities & Sanitary Drainage"
        ]
      },
      {
        id: "tcf_q4",
        title: "Site Pad Grading & Crane Offloading",
        tag: "Rigging & Placement",
        prompt: "Is pad leveled/compacted, and will site crane offload flatbeds or do we mobilize a boom truck?",
        options: [
          "Pad is Leveled & Compacted Gravel/Concrete (Client Offloads)",
          "Mobilize Contractor Boom Truck / Mobile Crane for Placement",
          "Aramco Camp Security Fence & Lighting Required"
        ]
      }
    ]
  },
  {
    id: "industrial_chem_tank",
    name: "Chemical Cleaning & Industrial Tank Decon",
    hint: "Chemical / Decon: Verify metallurgy, volume & H₂S purge standards.",
    questions: [
      {
        id: "chem_q1",
        title: "System Metallurgy & Chemical Loop",
        tag: "Process Metallurgy",
        prompt: "Confirm target metallurgy and chemical treatment protocol required.",
        options: [
          "Metallurgy: Carbon Steel Loop",
          "Metallurgy: Stainless Steel 304/316",
          "Target: H2S Scavenging & Degassing",
          "Target: Pyrophoric Iron Sulfide Neutralization",
          "Target: Pickling & Passivation"
        ]
      },
      {
        id: "chem_q2",
        title: "Chemical Waste & Safety Permits",
        tag: "HSE Compliance",
        prompt: "Confirm effluent neutralization, HazMat hauling, and confined space entry permits.",
        options: [
          "Effluent Neutralization Required on Site",
          "Off-Site Acid/Caustic HazMat Hauling to EDCO/Bee'ah",
          "Confined Space Entry (CSE) with Breathing Air Trailer",
          "Aramco Hot/Cold Work Permit Verified"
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
