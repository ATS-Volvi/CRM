import { Request, Response } from "express";
import { sequelize, User } from "@nexus-crm/database";
import { ALLOWED_USER_ROLES } from "../constants/roles";
import {
  DEFAULT_ENABLED_MODULES,
  EnabledModulesMap,
  MODULE_ROLE_MAP,
  getActiveRoles,
  computeEffectiveRoles,
} from "../constants/modules";

const KEY_ENABLED_MODULES = "enabledModules";
const KEY_ROLE_ACT_AS = "roleActAsMap";

async function readConfig<T>(key: string, fallback: T): Promise<T> {
  const SystemConfig = sequelize.models.SystemConfig;
  if (!SystemConfig) return fallback;
  const row: any = await SystemConfig.findByPk(key);
  if (!row || row.value == null) return fallback;
  return row.value as T;
}

async function writeConfig(key: string, value: any, updatedById?: string | null): Promise<void> {
  const SystemConfig = sequelize.models.SystemConfig;
  if (!SystemConfig) {
    throw new Error("SystemConfig model is not available");
  }
  await SystemConfig.upsert({
    key,
    value,
    updatedById: updatedById || null,
  });
}

/**
 * GET /api/v1/system/modules
 * Returns currently enabled modules and active roles (available to all authenticated users).
 */
export const getSystemModules = async (_req: Request, res: Response) => {
  try {
    const saved = await readConfig<Partial<EnabledModulesMap>>(KEY_ENABLED_MODULES, {});
    const enabledModules: EnabledModulesMap = { ...DEFAULT_ENABLED_MODULES, ...saved };
    const activeRoles = getActiveRoles(enabledModules);
    res.json({
      enabledModules,
      activeRoles,
      moduleDefinitions: MODULE_ROLE_MAP,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * PUT /api/v1/system/modules
 * Admin-only: enable or disable pluggable CRM modules.
 */
export const updateSystemModules = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id || null;
    const saved = await readConfig<Partial<EnabledModulesMap>>(KEY_ENABLED_MODULES, {});
    const incoming = req.body?.enabledModules || req.body || {};

    const next: EnabledModulesMap = {
      site_inspections:
        incoming.site_inspections !== undefined
          ? Boolean(incoming.site_inspections)
          : saved.site_inspections ?? DEFAULT_ENABLED_MODULES.site_inspections,
      field_service:
        incoming.field_service !== undefined
          ? Boolean(incoming.field_service)
          : saved.field_service ?? DEFAULT_ENABLED_MODULES.field_service,
      campaigns:
        incoming.campaigns !== undefined
          ? Boolean(incoming.campaigns)
          : saved.campaigns ?? DEFAULT_ENABLED_MODULES.campaigns,
    };

    await writeConfig(KEY_ENABLED_MODULES, next, userId);
    const activeRoles = getActiveRoles(next);

    res.json({
      success: true,
      enabledModules: next,
      activeRoles,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * GET /api/v1/system/roles-config
 * Admin-only: returns role-level "can act as" map + users with their additionalRoles.
 */
export const getRolesConfig = async (_req: Request, res: Response) => {
  try {
    const savedModules = await readConfig<Partial<EnabledModulesMap>>(KEY_ENABLED_MODULES, {});
    const enabledModules: EnabledModulesMap = { ...DEFAULT_ENABLED_MODULES, ...savedModules };
    const roleActAsMap = await readConfig<Record<string, string[]>>(KEY_ROLE_ACT_AS, {});
    const activeRoles = getActiveRoles(enabledModules);

    const users = await User.findAll({
      attributes: ["id", "name", "email", "role", "status", "additionalRoles", "roleDelegationExpiresAt"],
      order: [["name", "ASC"]],
    });

    res.json({
      allRoles: ALLOWED_USER_ROLES,
      activeRoles,
      roleActAsMap,
      users: users.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        status: u.status,
        additionalRoles: Array.isArray(u.additionalRoles) ? u.additionalRoles : [],
        roleDelegationExpiresAt: u.roleDelegationExpiresAt || null,
        effectiveRoles: computeEffectiveRoles(u, enabledModules, roleActAsMap),
      })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * PUT /api/v1/system/roles-config
 * Admin-only: updates role-level "can act as" inheritance map.
 */
export const updateRolesConfig = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id || null;
    const rawMap = req.body?.roleActAsMap;
    if (!rawMap || typeof rawMap !== "object") {
      return res.status(400).json({ error: "roleActAsMap object is required" });
    }

    const allowedSet = new Set<string>(ALLOWED_USER_ROLES);
    const cleaned: Record<string, string[]> = {};
    for (const [role, targets] of Object.entries(rawMap)) {
      if (!allowedSet.has(role) || !Array.isArray(targets)) continue;
      // Guardrail: never allow non-admin roles to inherit `admin` via role-level map
      cleaned[role] = Array.from(
        new Set(
          targets
            .map((t) => String(t).toLowerCase().trim())
            .filter((t) => allowedSet.has(t) && t !== role && (t !== "admin" || role === "admin"))
        )
      );
    }

    await writeConfig(KEY_ROLE_ACT_AS, cleaned, userId);
    res.json({ success: true, roleActAsMap: cleaned });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * PUT /api/v1/system/users/:userId/additional-roles
 * Admin-only: assign per-user extra ("act as") roles with optional expiration date.
 */
export const updateUserAdditionalRoles = async (req: Request, res: Response) => {
  try {
    const targetUserId = String(req.params.userId);
    const target: any = await User.findByPk(targetUserId);
    if (!target) {
      return res.status(404).json({ error: "User not found" });
    }

    const { additionalRoles, roleDelegationExpiresAt } = req.body;
    if (!Array.isArray(additionalRoles)) {
      return res.status(400).json({ error: "additionalRoles must be an array" });
    }

    const allowedSet = new Set<string>(ALLOWED_USER_ROLES);
    const cleanedRoles = Array.from(
      new Set(
        additionalRoles
          .map((r) => String(r).toLowerCase().trim())
          .filter((r) => allowedSet.has(r) && r !== target.role)
      )
    );

    const parsedExpiry = roleDelegationExpiresAt ? new Date(roleDelegationExpiresAt) : null;
    if (parsedExpiry && isNaN(parsedExpiry.getTime())) {
      return res.status(400).json({ error: "Invalid roleDelegationExpiresAt date" });
    }

    await target.update({
      additionalRoles: cleanedRoles,
      roleDelegationExpiresAt: parsedExpiry,
    });

    res.json({
      success: true,
      user: {
        id: target.id,
        name: target.name,
        email: target.email,
        role: target.role,
        additionalRoles: target.additionalRoles,
        roleDelegationExpiresAt: target.roleDelegationExpiresAt,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};
