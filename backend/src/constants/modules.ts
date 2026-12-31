import { ALLOWED_USER_ROLES } from "./roles";

export type ModuleKey = "site_inspections" | "field_service" | "campaigns";

export interface EnabledModulesMap {
  site_inspections: boolean;
  field_service: boolean;
  campaigns: boolean;
}

export const DEFAULT_ENABLED_MODULES: EnabledModulesMap = {
  site_inspections: true,
  field_service: true,
  campaigns: true,
};

export const CORE_ROLES = [
  "admin",
  "director",
  "manager",
  "sales_manager",
  "senior_ae",
  "sales_rep",
] as const;

export const MODULE_ROLE_MAP: Record<
  ModuleKey,
  { label: string; description: string; exclusiveRoles: string[] }
> = {
  site_inspections: {
    label: "Site Inspections",
    description: "Pre-sale site audits, lead qualification gate, mobile inspector app & HSE review.",
    exclusiveRoles: ["site_manager", "hse_officer"],
  },
  field_service: {
    label: "Field Service & Work Orders",
    description: "Post-sale work orders, technician scheduling, check-in/out & completion proof.",
    exclusiveRoles: ["technician"],
  },
  campaigns: {
    label: "Campaigns & Marketing",
    description: "Email/WhatsApp outreach campaigns, attribution & audience tracking.",
    exclusiveRoles: [],
  },
};

/**
 * Returns only the roles that are active given the currently enabled modules.
 * Shared `ops_manager` stays active as long as at least ONE field module is enabled.
 */
export function getActiveRoles(enabledModules: Partial<EnabledModulesMap> = {}): string[] {
  const modules: EnabledModulesMap = {
    ...DEFAULT_ENABLED_MODULES,
    ...enabledModules,
  };

  const active = new Set<string>(CORE_ROLES);

  if (modules.site_inspections) {
    MODULE_ROLE_MAP.site_inspections.exclusiveRoles.forEach((r) => active.add(r));
  }
  if (modules.field_service) {
    MODULE_ROLE_MAP.field_service.exclusiveRoles.forEach((r) => active.add(r));
  }
  if (modules.site_inspections || modules.field_service) {
    active.add("ops_manager");
  }

  return (ALLOWED_USER_ROLES as readonly string[]).filter((r) => active.has(r));
}

/**
 * Computes a user's effective roles:
 *   union(primaryRole, roleActAsMap[primaryRole], non-expired additionalRoles)
 *   intersected with getActiveRoles(enabledModules)
 */
export function computeEffectiveRoles(
  user: {
    role?: string | null;
    additionalRoles?: string[] | null;
    roleDelegationExpiresAt?: Date | string | null;
  },
  enabledModules: Partial<EnabledModulesMap> = DEFAULT_ENABLED_MODULES,
  roleActAsMap: Record<string, string[]> = {}
): string[] {
  const activeSet = new Set(getActiveRoles(enabledModules));
  const result = new Set<string>();

  const primary = String(user?.role || "").toLowerCase().trim();
  if (primary && activeSet.has(primary)) {
    result.add(primary);
  }

  // Role-level "can act as" inheritance
  const inherited = Array.isArray(roleActAsMap?.[primary]) ? roleActAsMap[primary] : [];
  for (const r of inherited) {
    const nr = String(r || "").toLowerCase().trim();
    if (nr && activeSet.has(nr)) result.add(nr);
  }

  // Per-user delegated extra roles (respect optional expiry)
  const expiresAt = user?.roleDelegationExpiresAt ? new Date(user.roleDelegationExpiresAt) : null;
  const isExpired = Boolean(expiresAt && !isNaN(expiresAt.getTime()) && expiresAt.getTime() < Date.now());
  if (!isExpired && Array.isArray(user?.additionalRoles)) {
    for (const r of user.additionalRoles) {
      const nr = String(r || "").toLowerCase().trim();
      if (nr && activeSet.has(nr)) result.add(nr);
    }
  }

  return Array.from(result);
}
