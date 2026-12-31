import { Request, Response } from "express";
import {
  sequelize,
  SiteBase,
  SiteFacility,
  SiteInspection,
  SiteInspectionService,
  SiteInspectionAttachment,
  ProjectSiteLocation,
  Lead,
  User,
} from "@nexus-crm/database";
import { parseLocationInput } from "../utils/siteLocationParser";
import { Op } from "sequelize";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import multer from "multer";
import {
  APPROVER_ROLES,
  getSiteInspectionGate,
  requestSiteInspection,
  saveInspectionDraft,
  validateForSubmit,
  submitInspection,
  reviewInspection,
  reassignInspection,
} from "../services/siteInspectionService";
import {
  getFileStorage,
  getUploadRoot,
  generateInspectionStorageKey,
  LocalFileStorage,
} from "../services/fileStorage";

// Multer memory storage configured for max 25MB files
export const uploadAttachments = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB
    files: 10,
  },
});

export const ALLOWED_MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
export const ALLOWED_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp", ".pdf"];

export function validateFileMagic(buffer: Buffer, mimeType: string, originalName: string): boolean {
  const ext = path.extname(originalName).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) return false;
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) return false;

  if (buffer.length < 4) return false;

  // Check magic bytes
  if (mimeType === "image/jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === "image/webp") {
    // RIFF....WEBP
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }
  if (mimeType === "application/pdf") {
    return buffer.toString("ascii", 0, 4) === "%PDF";
  }

  return true;
}

const UPLOAD_ROOT = getUploadRoot();


export const getMasterData = async (req: Request, res: Response) => {
  try {
    const bases = await SiteBase.findAll({
      where: { isActive: true },
      order: [["name", "ASC"]],
    });
    const facilities = await SiteFacility.findAll({
      where: { isActive: true },
      order: [
        ["sortOrder", "ASC"],
        ["area", "ASC"],
        ["name", "ASC"],
      ],
    });

    res.json({
      bases,
      facilities,
      roadConditions: ["Good", "Fair", "Poor"],
      volumeUnits: ["L", "m3", "ton", "loads"],
      serviceTypes: ["SEWAGE", "GENERAL", "HAZARDOUS"],
      storageDriver: (process.env.STORAGE_DRIVER || "local").toLowerCase(),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getSiteManagers = async (req: Request, res: Response) => {
  try {
    const siteManagers = await User.findAll({
      where: {
        role: {
          [Op.in]: ["site_manager", "ops_manager", "manager", "admin"]
        }
      },
      attributes: ["id", "name", "email", "role", "status", "phone"],
      order: [["name", "ASC"]],
    });
    res.json(siteManagers);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const createSiteBase = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!APPROVER_ROLES.includes(user?.role)) {
      return res.status(403).json({ error: "Only managers may add site bases." });
    }
    const base = await SiteBase.create({
      ...req.body,
      id: crypto.randomUUID(),
    });
    res.status(201).json(base);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const updateSiteBase = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!APPROVER_ROLES.includes(user?.role)) {
      return res.status(403).json({ error: "Only managers may update site bases." });
    }
    const base = await SiteBase.findByPk(req.params.id as string);
    if (!base) return res.status(404).json({ error: "Site base not found" });
    await base.update(req.body);
    res.json(base);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

const VALID_FACILITY_SERVICE_TYPES = ["SEWAGE", "GENERAL", "HAZARDOUS"] as const;

const SAUDI_AREA_COORDS: Record<string, { lat: number; lng: number; region: string }> = {
  neom: { lat: 28.0051, lng: 35.2536, region: "Tabuk Province" },
  jafurah: { lat: 25.2954, lng: 49.8921, region: "Eastern Province" },
  riyadh: { lat: 24.7136, lng: 46.6753, region: "Central Province" },
  jubail: { lat: 27.0145, lng: 49.6583, region: "Eastern Province" },
  jizan: { lat: 16.8892, lng: 42.5511, region: "Jazan Province" },
  jazan: { lat: 16.8892, lng: 42.5511, region: "Jazan Province" },
  dammam: { lat: 26.4207, lng: 50.0888, region: "Eastern Province" },
  yanbu: { lat: 24.0895, lng: 38.0618, region: "Western Province" },
  jeddah: { lat: 21.5433, lng: 39.1728, region: "Western Province" },
  "ras tanura": { lat: 26.6833, lng: 50.15, region: "Eastern Province" },
};

async function resolveFacilityPayload(body: any, existing?: any) {
  const serviceTypeRaw = body.serviceType ?? existing?.get?.("serviceType") ?? existing?.serviceType;
  const serviceType = String(serviceTypeRaw || "").toUpperCase().trim();
  if (!VALID_FACILITY_SERVICE_TYPES.includes(serviceType as any)) {
    throw new Error("serviceType must be SEWAGE, GENERAL, or HAZARDOUS");
  }

  const nameRaw = body.name !== undefined ? body.name : existing?.get?.("name") ?? existing?.name;
  const name = String(nameRaw || "").trim();
  if (!name) {
    throw new Error("Facility / dumping location name is required");
  }

  const area =
    body.area !== undefined
      ? body.area
        ? String(body.area).trim()
        : null
      : (existing?.get?.("area") ?? existing?.area ?? null);

  let region =
    body.region !== undefined
      ? body.region
        ? String(body.region).trim()
        : null
      : (existing?.get?.("region") ?? existing?.region ?? null);

  const nearestSiteLocationId =
    body.nearestSiteLocationId !== undefined
      ? body.nearestSiteLocationId || null
      : (existing?.get?.("nearestSiteLocationId") ?? existing?.nearestSiteLocationId ?? null);

  const mapLinkOrCoordinates =
    body.mapLinkOrCoordinates !== undefined
      ? body.mapLinkOrCoordinates
        ? String(body.mapLinkOrCoordinates).trim()
        : null
      : (existing?.get?.("mapLinkOrCoordinates") ?? existing?.mapLinkOrCoordinates ?? null);

  const notes =
    body.notes !== undefined
      ? body.notes
        ? String(body.notes).trim()
        : null
      : (existing?.get?.("notes") ?? existing?.notes ?? null);

  let lat = body.lat !== undefined && body.lat !== "" && body.lat !== null ? Number(body.lat) : NaN;
  let lng = body.lng !== undefined && body.lng !== "" && body.lng !== null ? Number(body.lng) : NaN;

  // If caller updated mapLinkOrCoordinates without explicit lat/lng, parse coordinates from it
  if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && body.mapLinkOrCoordinates) {
    const parsed = parseLocationInput(String(body.mapLinkOrCoordinates));
    if (parsed.latitude != null && parsed.longitude != null) {
      lat = parsed.latitude;
      lng = parsed.longitude;
    }
  }

  // Retain existing coordinates on updates when none are supplied
  if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && existing) {
    const prevLat = Number(existing?.get?.("lat") ?? existing?.lat);
    const prevLng = Number(existing?.get?.("lng") ?? existing?.lng);
    if (Number.isFinite(prevLat) && Number.isFinite(prevLng)) {
      lat = prevLat;
      lng = prevLng;
    }
  }

  // Fall back to linked ProjectSiteLocation coordinates if specified
  if ((!Number.isFinite(lat) || !Number.isFinite(lng)) && nearestSiteLocationId && ProjectSiteLocation) {
    const linkedSite: any = await ProjectSiteLocation.findByPk(nearestSiteLocationId);
    if (linkedSite) {
      const coords = linkedSite.mapLinkOrCoordinates || linkedSite.name;
      if (coords) {
        const parsed = parseLocationInput(String(coords));
        if (parsed.latitude != null && parsed.longitude != null) {
          lat = parsed.latitude;
          lng = parsed.longitude;
        }
      }
      if (!region && linkedSite.region) {
        region = linkedSite.region;
      }
    }
  }

  // Fall back to Saudi area centroid if area matches a known operational zone
  if (area) {
    const areaMeta = SAUDI_AREA_COORDS[area.toLowerCase()];
    if (areaMeta) {
      if (!region) region = areaMeta.region;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        lat = areaMeta.lat;
        lng = areaMeta.lng;
      }
    }
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
    throw new Error("Valid GPS coordinates, Google Maps link with coordinates, or known Saudi area is required");
  }

  const sortOrder =
    body.sortOrder !== undefined && body.sortOrder !== null && body.sortOrder !== ""
      ? parseInt(String(body.sortOrder), 10) || 0
      : (existing?.get?.("sortOrder") ?? existing?.sortOrder ?? 0);

  const isActive =
    body.isActive !== undefined
      ? Boolean(body.isActive)
      : (existing?.get?.("isActive") ?? existing?.isActive ?? true);

  return {
    serviceType,
    name,
    area,
    region,
    nearestSiteLocationId,
    mapLinkOrCoordinates,
    notes,
    lat: Math.round(lat * 100000) / 100000,
    lng: Math.round(lng * 100000) / 100000,
    sortOrder,
    isActive,
  };
}

export const listSiteFacilities = async (req: Request, res: Response) => {
  try {
    const { includeInactive, serviceType, area, search } = req.query;
    const where: any = {};

    if (String(includeInactive) !== "true") {
      where.isActive = true;
    }
    if (serviceType && serviceType !== "all" && VALID_FACILITY_SERVICE_TYPES.includes(String(serviceType).toUpperCase() as any)) {
      where.serviceType = String(serviceType).toUpperCase();
    }
    if (area && area !== "all") {
      where.area = String(area);
    }
    if (search && String(search).trim()) {
      const q = `%${String(search).trim()}%`;
      where[Op.or] = [
        { name: { [Op.like]: q } },
        { area: { [Op.like]: q } },
        { region: { [Op.like]: q } },
        { notes: { [Op.like]: q } },
      ];
    }

    const facilities = await SiteFacility.findAll({
      where,
      order: [
        ["sortOrder", "ASC"],
        ["area", "ASC"],
        ["name", "ASC"],
      ],
    });

    return res.json(facilities);
  } catch (error: any) {
    return res.status(500).json({ error: error.message || "Failed to fetch site facilities" });
  }
};

export const createSiteFacility = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!APPROVER_ROLES.includes(user?.role)) {
      return res.status(403).json({ error: "Only managers may add site facilities." });
    }
    const payload = await resolveFacilityPayload(req.body);
    const existing = await SiteFacility.findOne({
      where: {
        name: payload.name,
        serviceType: payload.serviceType,
      },
    });
    if (existing) {
      return res.status(400).json({
        error: `A ${payload.serviceType} facility named "${payload.name}" already exists.`,
      });
    }

    const facility = await SiteFacility.create({
      ...payload,
      id: crypto.randomUUID(),
    });
    res.status(201).json(facility);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const updateSiteFacility = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!APPROVER_ROLES.includes(user?.role)) {
      return res.status(403).json({ error: "Only managers may update site facilities." });
    }
    const facility = await SiteFacility.findByPk(req.params.id as string);
    if (!facility) return res.status(404).json({ error: "Site facility not found" });

    const payload = await resolveFacilityPayload(req.body, facility);
    const duplicate = await SiteFacility.findOne({
      where: {
        name: payload.name,
        serviceType: payload.serviceType,
        id: { [Op.ne]: facility.get("id") },
      },
    });
    if (duplicate) {
      return res.status(400).json({
        error: `Another ${payload.serviceType} facility named "${payload.name}" already exists.`,
      });
    }

    await facility.update(payload);
    res.json(facility);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const deleteSiteFacility = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!APPROVER_ROLES.includes(user?.role)) {
      return res.status(403).json({ error: "Only managers may remove site facilities." });
    }
    const id = String(req.params.id);
    const facility = await SiteFacility.findByPk(id);
    if (!facility) return res.status(404).json({ error: "Site facility not found" });

    const usageCount = await SiteInspectionService.count({ where: { facilityId: id } });
    if (usageCount > 0) {
      await facility.update({ isActive: false });
      return res.json({
        success: true,
        softDeactivated: true,
        message: "Facility is referenced by existing site inspections and was deactivated instead of deleted.",
        facility,
      });
    }

    await facility.destroy();
    return res.json({ success: true, softDeactivated: false, message: "Facility deleted successfully." });
  } catch (error: any) {
    return res.status(400).json({ error: error.message });
  }
};

export const listSiteInspections = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const { status, q, mine, assignmentState, priority } = req.query;

    const where: any = {};
    const andConditions: any[] = [];

    // Site Managers see their assigned inspections + unassigned / requested orders so new CRM requests instantly reflect on mobile app
    if (user?.role === "site_manager") {
      andConditions.push({
        [Op.or]: [
          { assignedToId: user?.id },
          { assignedToId: null },
          { status: "REQUESTED" },
          { assignmentState: "PENDING_CONFIRMATION" },
        ],
      });
    } else if (mine === "true") {
      where.assignedToId = user?.id;
    }

    if (status && status !== "ALL") {
      where.status = status;
    }

    if (assignmentState) {
      where.assignmentState = assignmentState;
    }

    if (priority) {
      where.priority = priority;
    }

    if (q) {
      const queryStr = `%${String(q).trim()}%`;
      andConditions.push({
        [Op.or]: [
          { inspectionNumber: { [Op.like]: queryStr } },
          { clientOrganization: { [Op.like]: queryStr } },
          { siteName: { [Op.like]: queryStr } },
          { rfqNumber: { [Op.like]: queryStr } },
        ],
      });
    }

    if (andConditions.length > 0) {
      where[Op.and] = andConditions;
    }

    const inspections = await SiteInspection.findAll({
      where,
      include: [
        { model: Lead, as: "lead", attributes: ["id", "firstName", "lastName", "company", "leadNumber", "status"] },
        { model: User, as: "assignedTo", attributes: ["id", "name", "email", "role"] },
        { model: SiteBase, as: "base" },
        { model: SiteInspectionService, as: "services" },
        { model: SiteInspectionAttachment, as: "attachments", attributes: ["id", "fileName", "mimeType", "tag"] },
      ],
      order: [["createdAt", "DESC"]],
    });

    res.json(inspections);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getSiteInspectionById = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const inspection: any = await SiteInspection.findByPk(req.params.id as string, {
      include: [
        { model: Lead, as: "lead" },
        { model: User, as: "assignedTo", attributes: ["id", "name", "email", "role"] },
        { model: User, as: "reviewedBy", attributes: ["id", "name", "email", "role"] },
        { model: SiteBase, as: "base" },
        {
          model: SiteInspectionService,
          as: "services",
          include: [{ model: SiteFacility, as: "facility" }],
        },
        {
          model: SiteInspectionAttachment,
          as: "attachments",
          include: [{ model: User, as: "uploadedBy", attributes: ["id", "name"] }],
        },
      ],
    });

    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    // Isolation check for Site Manager: can only view inspections assigned to them or unassigned
    if (user?.role === "site_manager" && inspection.assignedToId && inspection.assignedToId !== user.id) {
      return res.status(403).json({ error: "Access denied: you may only view inspections assigned to you." });
    }

    res.json(inspection);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const saveSiteInspectionDraft = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing: any = await SiteInspection.findByPk(id);
    if (!existing) return res.status(404).json({ error: "Site inspection not found" });

    if (!canWriteInspection(user, existing)) {
      return res.status(403).json({ error: READ_ONLY_INSPECTION_MESSAGE });
    }

    const updated = await saveInspectionDraft(id, req.body, user?.id);
    res.json(updated);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const checkCompleteness = async (req: Request, res: Response) => {
  try {
    const result = await validateForSubmit(req.params.id as string);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const submitSiteInspection = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;

    const existing: any = await SiteInspection.findByPk(id);
    if (!existing) return res.status(404).json({ error: "Site inspection not found" });

    if (!canWriteInspection(user, existing)) {
      return res.status(403).json({ error: READ_ONLY_INSPECTION_MESSAGE });
    }

    const inspection = await submitInspection(id, req.body, user?.id);
    res.json(inspection);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const reviewSiteInspection = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;
    const action = req.body.action || req.body.decision;
    const comment = req.body.comment;

    if (!user || !APPROVER_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Only authorized managers or approvers may review inspections." });
    }

    const reviewed = await reviewInspection(id, action, user.id, user.role, comment);
    res.json(reviewed);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const reassignSiteInspection = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const id = req.params.id as string;
    const { assignedToId, reason } = req.body;

    const isApprover = APPROVER_ROLES.includes(user?.role);
    const isAllowed =
      isApprover ||
      user?.role === "sales_rep" ||
      user?.role === "senior_ae" ||
      user?.role === "manager" ||
      user?.role === "sales_manager";
    if (!user || !isAllowed) {
      return res.status(403).json({ error: "Access denied: unauthorized to assign site inspections." });
    }

    const resolvedReason = (reason && String(reason).trim()) || "Manual assignment by representative";
    const reassigned = await reassignInspection(id, assignedToId, user.role, resolvedReason, user.id, req.ip);
    res.json(reassigned);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// Sanitize filename to prevent header injection or special character exploits
function sanitizeFileName(rawName: string): string {
  // Strip null bytes, control characters, quotes, semicolons, path separators
  const base = path.basename(rawName).replace(/[\r\n\0"';\\/]/g, "_").trim();
  return base || "attachment";
}

export const READ_ONLY_INSPECTION_MESSAGE =
  "Access denied: only the assigned site inspector can modify this inspection. Your access is read-only.";

export function canWriteInspection(user: any, inspection: any): boolean {
  if (!user || user.role !== "site_manager") {
    return false;
  }
  return !inspection.assignedToId || inspection.assignedToId === user.id;
}

// Helper to verify user permissions and inspection editability for attachment modifications
async function checkAttachmentPermissionAndEditable(
  inspectionId: string,
  user: any
): Promise<{ inspection: any; errorStatus?: number; errorMessage?: string }> {
  const inspection: any = await SiteInspection.findByPk(inspectionId);
  if (!inspection) {
    return { inspection: null, errorStatus: 404, errorMessage: "Site inspection not found" };
  }

  // Permission check: only the assigned site inspector may modify attachments
  if (!canWriteInspection(user, inspection)) {
    return {
      inspection,
      errorStatus: 403,
      errorMessage: READ_ONLY_INSPECTION_MESSAGE,
    };
  }

  // Inspection must be in an editable status
  const EDITABLE_STATUSES = ["REQUESTED", "DRAFT", "CHANGES_REQUESTED"];
  if (!EDITABLE_STATUSES.includes(inspection.status)) {
    return {
      inspection,
      errorStatus: 400,
      errorMessage: `Cannot modify attachments when inspection status is ${inspection.status}.`,
    };
  }

  return { inspection };
}

/**
 * POST /site-inspections/:id/attachments/presign
 * body: { fileName, mimeType, sizeBytes }
 */
export const presignAttachmentUpload = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const inspectionId = req.params.id as string;
    const { fileName, mimeType, sizeBytes } = req.body;

    if (!fileName || !mimeType || typeof sizeBytes !== "number") {
      return res.status(400).json({ error: "fileName, mimeType, and sizeBytes are required." });
    }

    const { errorStatus, errorMessage } = await checkAttachmentPermissionAndEditable(inspectionId, user);
    if (errorStatus) {
      return res.status(errorStatus).json({ error: errorMessage });
    }

    // Validate extension & mime
    const ext = path.extname(fileName).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
      return res.status(400).json({ error: `Extension '${ext}' is not allowed. Allowed: ${ALLOWED_EXTENSIONS.join(", ")}` });
    }
    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return res.status(400).json({ error: `MIME type '${mimeType}' is not allowed. Allowed: ${ALLOWED_MIME_TYPES.join(", ")}` });
    }

    // Validate size (max 25MB)
    const MAX_SIZE = 25 * 1024 * 1024;
    if (sizeBytes <= 0 || sizeBytes > MAX_SIZE) {
      return res.status(400).json({ error: "File size exceeds the 25 MB limit or is invalid." });
    }

    // Max 30 files per inspection
    const existingCount = await SiteInspectionAttachment.count({ where: { inspectionId } });
    if (existingCount >= 30) {
      return res.status(400).json({ error: "Maximum limit of 30 attachments per inspection exceeded." });
    }

    const storageKey = generateInspectionStorageKey(inspectionId, ext);
    const storage = getFileStorage();
    const expiresIn = 300; // 5 minutes

    const uploadUrl = await storage.getSignedUploadUrl(storageKey, {
      contentType: mimeType,
      expiresInSeconds: expiresIn,
    });

    res.json({
      uploadUrl,
      storageKey,
      expiresIn,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

/**
 * POST /site-inspections/:id/attachments/complete
 * body: { storageKey, fileName, caption, tag }
 */
export const completeAttachmentUpload = async (req: Request, res: Response) => {
  const inspectionId = req.params.id as string;
  const user = (req as any).user;
  const { storageKey, fileName, caption, tag } = req.body;
  const storage = getFileStorage();

  if (!storageKey || !fileName) {
    return res.status(400).json({ error: "storageKey and fileName are required." });
  }

  // 1. Confirm the key belongs to this inspection
  // Strict regex: site-inspections/<this inspectionId>/<uuid><ext>
  // Disallows backslashes, "..", or foreign inspection IDs
  if (storageKey.includes("..") || storageKey.includes("\\")) {
    return res.status(400).json({ error: "Invalid storageKey: path traversal or backslashes detected." });
  }

  const expectedPattern = new RegExp(`^site-inspections/${inspectionId}/[0-9a-fA-F-]+(\\.[a-zA-Z0-9]+)$`);
  if (!expectedPattern.test(storageKey)) {
    return res.status(400).json({ error: "Invalid storageKey: key does not belong to this inspection or format is invalid." });
  }

  const { errorStatus, errorMessage } = await checkAttachmentPermissionAndEditable(inspectionId, user);
  if (errorStatus) {
    return res.status(errorStatus).json({ error: errorMessage });
  }

  // Prevent duplicate registration of the same storageKey
  const duplicate = await SiteInspectionAttachment.findOne({ where: { storagePath: storageKey } });
  if (duplicate) {
    return res.status(400).json({ error: "Attachment with this storage key has already been registered." });
  }

  const existingCount = await SiteInspectionAttachment.count({ where: { inspectionId } });
  if (existingCount >= 30) {
    await storage.deleteObject(storageKey).catch(() => {});
    return res.status(400).json({ error: "Maximum limit of 30 attachments per inspection exceeded." });
  }

  // 2. Read first bytes and size from storage
  let head: any;
  try {
    head = await storage.getObjectHead(storageKey, 64);
  } catch (headErr: any) {
    return res.status(400).json({ error: `Failed to inspect uploaded file in storage: ${headErr.message}` });
  }

  const MAX_SIZE = 25 * 1024 * 1024;
  if (!head || head.contentLength <= 0 || head.contentLength > MAX_SIZE) {
    await storage.deleteObject(storageKey).catch(() => {});
    return res.status(400).json({ error: "Uploaded file is empty or exceeds the 25 MB limit." });
  }

  // Determine mime from extension and validate magic bytes
  const ext = path.extname(fileName).toLowerCase();
  let mimeType = head.contentType;
  if (!mimeType || mimeType === "application/octet-stream") {
    if (ext === ".jpg" || ext === ".jpeg") mimeType = "image/jpeg";
    else if (ext === ".png") mimeType = "image/png";
    else if (ext === ".webp") mimeType = "image/webp";
    else if (ext === ".pdf") mimeType = "application/pdf";
  }

  const firstBytes = head.firstBytes || Buffer.alloc(0);
  const isValid = validateFileMagic(firstBytes, mimeType, fileName);
  if (!isValid) {
    await storage.deleteObject(storageKey).catch(() => {});
    return res.status(400).json({ error: "Uploaded file content does not match declared type (magic byte check failed)." });
  }

  // 3. Extract EXIF GPS with exifr if image
  let latitude: number | null = null;
  let longitude: number | null = null;
  let takenAt: Date | null = null;

  if (mimeType.startsWith("image/")) {
    try {
      const exifr = require("exifr");
      let exifBuffer = firstBytes;
      if (storage instanceof LocalFileStorage) {
        const fullLocalPath = path.resolve(UPLOAD_ROOT, storageKey);
        if (fs.existsSync(fullLocalPath)) {
          exifBuffer = fs.readFileSync(fullLocalPath);
        }
      } else {
        try {
          const s3Head = await storage.getObjectHead(storageKey, 65536);
          if (s3Head.firstBytes) exifBuffer = s3Head.firstBytes;
        } catch {}
      }

      const exifData = await exifr.parse(exifBuffer, { gps: true, tiff: true });
      if (exifData) {
        if (typeof exifData.latitude === "number") latitude = exifData.latitude;
        if (typeof exifData.longitude === "number") longitude = exifData.longitude;
        if (exifData.DateTimeOriginal) takenAt = new Date(exifData.DateTimeOriginal);
      }
    } catch (exifErr) {
      // EXIF parsing is non-fatal
    }
  }

  const sanitized = sanitizeFileName(fileName);

  // 4. Create SiteInspectionAttachments row
  try {
    const att = await SiteInspectionAttachment.create({
      id: crypto.randomUUID(),
      inspectionId,
      fileName: sanitized,
      mimeType,
      sizeBytes: head.contentLength,
      storagePath: storageKey,
      caption: caption || null,
      tag: tag || "Site Overview",
      latitude,
      longitude,
      takenAt: takenAt || new Date(),
      uploadedById: user?.id || null,
    });

    res.status(201).json(att);
  } catch (createErr: any) {
    await storage.deleteObject(storageKey).catch(() => {});
    res.status(500).json({ error: createErr.message });
  }
};

export const uploadSiteAttachments = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const inspectionId = req.params.id as string;

    const files = (req.files as Express.Multer.File[]) || (req.file ? [req.file] : []);

    if (files.length === 0) {
      return res.status(400).json({ error: "No files uploaded." });
    }

    // Validate magic bytes and format first
    for (const file of files) {
      if (!validateFileMagic(file.buffer, file.mimetype, file.originalname)) {
        return res.status(400).json({
          error: `File ${file.originalname} is not a valid JPEG, PNG, WEBP, or PDF file.`,
        });
      }
    }

    const { errorStatus, errorMessage } = await checkAttachmentPermissionAndEditable(inspectionId, user);
    if (errorStatus) {
      return res.status(errorStatus).json({ error: errorMessage });
    }

    const existingCount = await SiteInspectionAttachment.count({ where: { inspectionId } });
    if (existingCount + files.length > 30) {
      return res.status(400).json({ error: "Maximum limit of 30 attachments per inspection exceeded." });
    }

    const storage = getFileStorage();
    const createdAttachments: any[] = [];

    for (const file of files) {
      let latitude: number | null = null;
      let longitude: number | null = null;
      let takenAt: Date | null = null;

      if (file.mimetype.startsWith("image/")) {
        try {
          const exifr = require("exifr");
          const exifData = await exifr.parse(file.buffer, { gps: true, tiff: true });
          if (exifData) {
            if (typeof exifData.latitude === "number") latitude = exifData.latitude;
            if (typeof exifData.longitude === "number") longitude = exifData.longitude;
            if (exifData.DateTimeOriginal) takenAt = new Date(exifData.DateTimeOriginal);
          }
        } catch (exifErr) {
          // EXIF parsing non-fatal
        }
      }

      const fileExt = path.extname(file.originalname).toLowerCase();
      const storageKey = generateInspectionStorageKey(inspectionId, fileExt);

      await storage.putObject(storageKey, file.buffer, {
        contentType: file.mimetype,
      });

      const sanitized = sanitizeFileName(file.originalname);

      const att = await SiteInspectionAttachment.create({
        id: crypto.randomUUID(),
        inspectionId,
        fileName: sanitized,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        storagePath: storageKey,
        caption: req.body.caption || null,
        tag: req.body.tag || "Site Overview",
        latitude,
        longitude,
        takenAt: takenAt || new Date(),
        uploadedById: user?.id || null,
      });

      createdAttachments.push(att);
    }

    res.status(201).json(createdAttachments);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const updateAttachmentMetadata = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const attId = req.params.attId as string;
    const { caption, tag } = req.body;
    const user = (req as any).user;

    const { errorStatus, errorMessage } = await checkAttachmentPermissionAndEditable(id, user);
    if (errorStatus) {
      return res.status(errorStatus).json({ error: errorMessage });
    }

    const att: any = await SiteInspectionAttachment.findOne({
      where: { id: attId, inspectionId: id },
    });
    if (!att) return res.status(404).json({ error: "Attachment not found" });

    await att.update({
      ...(caption !== undefined ? { caption } : {}),
      ...(tag !== undefined ? { tag } : {}),
    });

    res.json(att);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const deleteAttachment = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const attId = req.params.attId as string;
    const user = (req as any).user;

    // Check permission and editable status (must not be SUBMITTED or APPROVED)
    const { errorStatus, errorMessage } = await checkAttachmentPermissionAndEditable(id, user);
    if (errorStatus) {
      return res.status(errorStatus).json({ error: errorMessage });
    }

    const att: any = await SiteInspectionAttachment.findOne({
      where: { id: attId, inspectionId: id },
    });
    if (!att) return res.status(404).json({ error: "Attachment not found" });

    const storage = getFileStorage();
    // Delete from storage (handles both local and s3)
    try {
      await storage.deleteObject(att.storagePath);
    } catch (e) {
      console.warn("Failed to delete stored object:", e);
    }

    // Also support fallback cleanup for older rows with legacy relative paths
    const fullPath = path.resolve(UPLOAD_ROOT, att.storagePath);
    if (fullPath.startsWith(UPLOAD_ROOT) && fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch (e) {
        console.warn("Failed to delete physical file:", e);
      }
    }

    await att.destroy();
    res.json({ success: true, message: "Attachment deleted" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getAttachmentFile = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const attId = req.params.attId as string;
    const user = (req as any).user;

    const inspection: any = await SiteInspection.findByPk(id, {
      include: [{ model: Lead, as: "lead" }],
    });
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    // Download authorization check:
    // Allowed: approvers, assigned site_manager, admin, or the lead owner
    const isApprover = APPROVER_ROLES.includes(user?.role);
    const isAssigned = inspection.assignedToId === user?.id;
    const isLeadOwner = inspection.lead?.assignedToId === user?.id;
    const isAdmin = user?.role === "admin";

    if (!isApprover && !isAssigned && !isLeadOwner && !isAdmin) {
      return res.status(403).json({ error: "Access denied: you do not have permission to view attachments for this inspection." });
    }

    const att: any = await SiteInspectionAttachment.findOne({
      where: { id: attId, inspectionId: id },
    });
    if (!att) return res.status(404).json({ error: "Attachment not found" });

    const driver = (process.env.STORAGE_DRIVER || "local").toLowerCase();
    const safeName = sanitizeFileName(att.fileName);

    // If driver is s3, return JSON or redirect to short-lived (60 second) signed download URL
    if (driver === "s3") {
      const storage = getFileStorage();
      const signedUrl = await storage.getSignedDownloadUrl(att.storagePath, {
        expiresInSeconds: 60,
        responseContentDisposition: `inline; filename="${safeName}"`,
      });

      // If client requested JSON via Accept header or format query param, return JSON
      if (req.headers.accept?.includes("application/json") || req.query.format === "json") {
        return res.json({ url: signedUrl, expiresIn: 60 });
      }

      return res.redirect(signedUrl);
    }

    // Local driver or fallback for legacy files
    const safePath = path.resolve(UPLOAD_ROOT, att.storagePath);
    if (!safePath.startsWith(UPLOAD_ROOT)) {
      return res.status(403).json({ error: "Path traversal rejected" });
    }

    if (!fs.existsSync(safePath)) {
      return res.status(404).json({ error: "File not found on storage" });
    }

    res.setHeader("Content-Type", att.mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    fs.createReadStream(safePath).pipe(res);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getLeadSiteInspection = async (req: Request, res: Response) => {
  try {
    const leadId = req.params.leadId as string;
    const gate = await getSiteInspectionGate(leadId);

    const inspection = await SiteInspection.findOne({
      where: {
        leadId,
        status: { [Op.ne]: "CANCELLED" },
      },
      include: [
        { model: SiteInspectionService, as: "services" },
        { model: SiteInspectionAttachment, as: "attachments" },
        { model: SiteBase, as: "base" },
        { model: User, as: "assignedTo", attributes: ["id", "name", "email", "role"] },
        { model: User, as: "requestedInspector", attributes: ["id", "name", "email", "role"] },
      ],
      order: [["createdAt", "DESC"]],
    });

    res.json({
      gate,
      inspection,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const cancelInspectionEndpoint = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const inspection: any = await SiteInspection.findByPk(id);
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    inspection.status = "CANCELLED";
    await inspection.save();

    if (inspection.leadId) {
      await Lead.update(
        {
          siteInspectionStatus: "NOT_REQUESTED",
          siteInspectionId: null,
        },
        { where: { id: inspection.leadId } }
      );
    }

    res.json({ success: true, message: "Site inspection cancelled successfully" });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const requestLeadSiteInspectionEndpoint = async (req: Request, res: Response) => {
  try {
    const leadId = req.params.leadId as string;
    const user = (req as any).user;
    const { requestNote } = req.body;

    const inspection = await requestSiteInspection(leadId, user?.id, requestNote, req.body, user?.role);
    res.status(201).json(inspection);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// ==========================================
// PHASE 2 STAGE A SETTINGS & GOVERNANCE ENDPOINTS
// ==========================================
import {
  getSettings,
  updateSettings,
  listHolidays,
  addHoliday,
  updateHoliday,
  deleteHoliday,
  getInspectorProfiles,
  getInspectorProfileByUserId,
  upsertInspectorProfile,
} from "../services/siteInspectionSettingsService";
import { getSiteInspectionAuditLogs } from "../services/siteInspectionAuditService";
import { bulkAssignInspections } from "../services/siteInspectionAssignmentService";

const SETTINGS_ALLOWED_ROLES = ["admin", "director", "ops_manager"];

export const getSiteInspectionSettings = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: settings are restricted to Ops Manager, Director, and Admin." });
    }
    const settings = await getSettings();
    res.json(settings);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const updateSiteInspectionSettings = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: settings can only be modified by Ops Manager, Director, or Admin." });
    }
    const result = await updateSettings(req.body, user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const listSiteHolidays = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: holidays can only be viewed by Ops Manager, Director, or Admin." });
    }
    const holidays = await listHolidays(req.query.all !== "true");
    res.json(holidays);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const createSiteHoliday = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: holidays can only be created by Ops Manager, Director, or Admin." });
    }
    const { date, name } = req.body;
    const holiday = await addHoliday(date, name, user.id, user.role);
    res.status(201).json(holiday);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const updateSiteHoliday = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: holidays can only be updated by Ops Manager, Director, or Admin." });
    }
    const id = req.params.id as string;
    const holiday = await updateHoliday(id, req.body, user.id, user.role);
    res.json(holiday);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const deleteSiteHoliday = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: holidays can only be deleted by Ops Manager, Director, or Admin." });
    }
    const id = req.params.id as string;
    await deleteHoliday(id, user.id, user.role);
    res.json({ success: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const listInspectorProfiles = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: inspector profiles are restricted to Ops Manager, Director, and Admin." });
    }
    const profiles = await getInspectorProfiles();
    res.json(profiles);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const getInspectorProfile = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const targetUserId = req.params.userId as string;
    // Allow inspector to view own profile, or manager/admin to view any
    if (user.id !== targetUserId && !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied" });
    }
    const profile = await getInspectorProfileByUserId(targetUserId);
    res.json(profile);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const updateInspectorProfile = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: only Ops Manager, Director, or Admin can edit inspector profiles." });
    }
    const targetUserId = req.params.userId as string;
    const profile = await upsertInspectorProfile(targetUserId, req.body, user.id, user.role, req.ip);
    res.json(profile);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const listSiteInspectionAuditLogs = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: audit logs are restricted to Ops Manager, Director, and Admin." });
    }
    const result = await getSiteInspectionAuditLogs({
      inspectionId: req.query.inspectionId as string,
      entityType: req.query.entityType as string,
      action: req.query.action as string,
      actorId: req.query.actorId as string,
      limit: req.query.limit ? parseInt(req.query.limit as string, 10) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset as string, 10) : undefined,
    });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const bulkAssignSiteInspectionsEndpoint = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: bulk assignment is restricted to Ops Manager, Director, and Admin." });
    }
    const { inspectionIds, targetAssigneeId, reason } = req.body;
    if (!Array.isArray(inspectionIds) || inspectionIds.length === 0) {
      return res.status(400).json({ error: "inspectionIds must be a non-empty array of UUIDs" });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: "A reason is required when bulk-assigning inspections." });
    }
    const result = await bulkAssignInspections(
      inspectionIds,
      targetAssigneeId || null,
      String(reason).trim(),
      user.id,
      user.role
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

// ─── Stage B: Inspector State Machine & Timelines Controllers ────────────────

export const acceptInspectionHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const inspection: any = await SiteInspection.findByPk(req.params.id as string);
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    // Allow site managers and approvers to accept requested or unassigned inspections
    if (user.role !== "site_manager" && !APPROVER_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Only site inspectors or managers may accept site inspections." });
    }

    if (inspection.assignedToId && inspection.assignedToId !== user.id && !APPROVER_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: only the assigned site inspector may accept this inspection." });
    }

    const { acceptInspection } = require("../services/siteInspectionService");
    const result = await acceptInspection(req.params.id as string, user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const declineInspectionHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const inspection: any = await SiteInspection.findByPk(req.params.id as string);
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    if (!canWriteInspection(user, inspection)) {
      return res.status(403).json({ error: READ_ONLY_INSPECTION_MESSAGE });
    }

    const { reason } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: "A decline reason is mandatory." });
    }
    const { declineInspection } = require("../services/siteInspectionService");
    const result = await declineInspection(req.params.id as string, String(reason).trim(), user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const scheduleInspectionVisitHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const inspection: any = await SiteInspection.findByPk(req.params.id as string);
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    if (!canWriteInspection(user, inspection)) {
      return res.status(403).json({ error: READ_ONLY_INSPECTION_MESSAGE });
    }

    const { scheduledVisitAt } = req.body;
    if (!scheduledVisitAt) {
      return res.status(400).json({ error: "scheduledVisitAt datetime is required." });
    }
    const { scheduleInspectionVisit } = require("../services/siteInspectionService");
    const result = await scheduleInspectionVisit(req.params.id as string, new Date(scheduledVisitAt), user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const startInspectionVisitHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const inspection: any = await SiteInspection.findByPk(req.params.id as string);
    if (!inspection) return res.status(404).json({ error: "Site inspection not found" });

    if (!canWriteInspection(user, inspection)) {
      return res.status(403).json({ error: READ_ONLY_INSPECTION_MESSAGE });
    }

    const { startInspectionVisit } = require("../services/siteInspectionService");
    const result = await startInspectionVisit(req.params.id as string, user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const requestMoreTimeHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const { hoursRequested, reason } = req.body;
    if (!hoursRequested || Number(hoursRequested) <= 0) {
      return res.status(400).json({ error: "hoursRequested must be greater than 0." });
    }
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: "A reason explaining the extension is required." });
    }
    const { requestMoreTime } = require("../services/siteInspectionService");
    const result = await requestMoreTime(req.params.id as string, Number(hoursRequested), String(reason).trim(), user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const reviewMoreTimeHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: extension requests can only be reviewed by Ops Manager, Director, or Admin." });
    }
    const { action, comment } = req.body;
    if (action !== "APPROVE" && action !== "REJECT") {
      return res.status(400).json({ error: "action must be APPROVE or REJECT." });
    }
    const { reviewMoreTimeRequest } = require("../services/siteInspectionService");
    const result = await reviewMoreTimeRequest(req.params.id as string, action, user.id, user.role, comment, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const markWaitingOnClientHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const { reason, expectedAt } = req.body;
    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ error: "A reason is mandatory when marking waiting on client." });
    }
    const { pauseSlaClock } = require("../services/siteInspectionSlaService");
    const result = await pauseSlaClock(
      req.params.id as string,
      String(reason).trim(),
      expectedAt ? new Date(expectedAt) : null,
      user.id,
      user.role,
      req.ip
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const resumeFromWaitingOnClientHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });
    const { resumeSlaClock } = require("../services/siteInspectionSlaService");
    const result = await resumeSlaClock(req.params.id as string, user.id, user.role, req.ip);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const overrideDueDateHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || !SETTINGS_ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({ error: "Access denied: due dates can only be overridden by Ops Manager, Director, or Admin." });
    }
    const { milestone, newDueAt, reason } = req.body;
    if (!milestone || !newDueAt || !reason || !String(reason).trim()) {
      return res.status(400).json({ error: "milestone, newDueAt, and a mandatory reason are required." });
    }
    const { overrideDueDate } = require("../services/siteInspectionSlaService");
    const result = await overrideDueDate(
      req.params.id as string,
      milestone,
      new Date(newDueAt),
      String(reason).trim(),
      user.id,
      user.role,
      req.ip
    );
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
};

export const getAutomationHealthHandler = async (req: Request, res: Response) => {
  try {
    const { getAutomationHealth } = require("../services/siteInspectionAutomationScanner");
    const health = await getAutomationHealth();
    res.json(health);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
};

export const optimizeSiteInspectionRouteHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const { inspectionIds, startLocation, returnToBase, mode } = req.body || {};

    let targetInspections: any[] = [];

    if (Array.isArray(inspectionIds) && inspectionIds.length > 0) {
      targetInspections = await SiteInspection.findAll({
        where: { id: { [Op.in]: inspectionIds } },
        include: [{ model: sequelize.models.Lead, as: "lead", required: false }]
      });
    } else {
      // Default: fetch the active inspections assigned to this user (or all if manager/admin)
      const whereClause: any = {
        status: { [Op.in]: ["REQUESTED", "DRAFT", "SCHEDULED", "CHANGES_REQUESTED"] }
      };
      if (user.role === "site_manager" || req.query.mine === "true") {
        whereClause.assignedToId = user.id;
      }
      targetInspections = await SiteInspection.findAll({
        where: whereClause,
        include: [{ model: sequelize.models.Lead, as: "lead", required: false }],
        order: [["dueAt", "ASC"]],
        limit: 15
      });
    }

    if (targetInspections.length === 0) {
      return res.status(200).json({
        success: true,
        optimizedOrder: [],
        legs: [],
        totalDistanceKm: 0,
        totalEstimatedMinutes: 0,
        estimatedFuelLitres: 0,
        unoptimizedDistanceKm: 0,
        distanceSavedKm: 0,
        timeSavedMinutes: 0,
        fuelSavedLitres: 0,
        googleMapsUrl: "",
        unresolvedCount: 0,
        modeUsed: mode || "SHORTEST_DISTANCE"
      });
    }

    // Determine startLocation if not provided
    let resolvedStart = startLocation;
    if (!resolvedStart && targetInspections[0]?.baseId) {
      const base: any = await SiteBase.findByPk(targetInspections[0].baseId);
      if (base && base.latitude && base.longitude) {
        resolvedStart = {
          name: base.name || "Operations Base",
          latitude: Number(base.latitude),
          longitude: Number(base.longitude)
        };
      }
    }

    if (!resolvedStart) {
      const defaultBase: any = await SiteBase.findOne();
      if (defaultBase && defaultBase.latitude && defaultBase.longitude) {
        resolvedStart = {
          name: defaultBase.name || "Operations Base",
          latitude: Number(defaultBase.latitude),
          longitude: Number(defaultBase.longitude)
        };
      } else {
        resolvedStart = {
          name: "Operations Base",
          latitude: 25.55,
          longitude: 49.85
        };
      }
    }

    const { optimizeDailyRoute } = require("../services/siteInspectionRouteOptimizer");
    const result = optimizeDailyRoute(targetInspections, {
      startLocation: resolvedStart,
      returnToBase: returnToBase !== false,
      mode: mode || "SHORTEST_DISTANCE"
    });

    res.json({ success: true, ...result });
  } catch (error: any) {
    console.error("[optimizeSiteInspectionRouteHandler] Error:", error);
    res.status(500).json({ error: error.message });
  }
};

export const updateSiteInspectionLocationHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user) return res.status(401).json({ error: "Unauthorized" });

    const id = req.params.id as string;
    const { locationInput, siteAreaName, latitude, longitude, siteAddress } = req.body || {};

    const inspection = await SiteInspection.findByPk(id);
    if (!inspection) {
      return res.status(404).json({ error: "Site inspection not found" });
    }

    const { parseLocationInput } = require("../utils/siteLocationParser");

    let finalLat: number | null = (latitude != null && !isNaN(Number(latitude))) ? Number(latitude) : null;
    let finalLng: number | null = (longitude != null && !isNaN(Number(longitude))) ? Number(longitude) : null;
    let finalArea: string | null = siteAreaName ? String(siteAreaName).trim() : null;
    let source: string = "MANUAL_INPUT";

    if (locationInput && typeof locationInput === "string" && locationInput.trim()) {
      const parsed = parseLocationInput(locationInput.trim());
      if (parsed.latitude != null && parsed.longitude != null) {
        finalLat = parsed.latitude;
        finalLng = parsed.longitude;
      }
      if (!finalArea || finalArea === "Location not set" || finalArea === "Location Unspecified") {
        finalArea = parsed.areaName;
      }
      source = parsed.source;
    }

    const updateFields: any = {
      siteLocationSource: source
    };

    if (finalArea) {
      updateFields.siteAreaName = finalArea;
    }
    if (siteAddress) {
      updateFields.siteAddress = String(siteAddress).trim();
    }
    if (finalLat != null && finalLng != null) {
      updateFields.latitude = finalLat;
      updateFields.longitude = finalLng;
      updateFields.siteLatitudeHint = finalLat;
      updateFields.siteLongitudeHint = finalLng;
    }

    await inspection.update(updateFields);

    // Also update associated Lead coordinates if set
    if (inspection.leadId && finalLat != null && finalLng != null) {
      await Lead.update(
        { latitude: finalLat, longitude: finalLng },
        { where: { id: inspection.leadId } }
      ).catch(() => {});
    }

    res.json({
      success: true,
      message: "Location updated successfully",
      inspection: {
        id: inspection.id,
        inspectionNumber: inspection.inspectionNumber,
        siteAreaName: inspection.siteAreaName,
        siteAddress: inspection.siteAddress,
        latitude: inspection.latitude,
        longitude: inspection.longitude,
        siteLocationSource: inspection.siteLocationSource
      }
    });
  } catch (error: any) {
    console.error("[updateSiteInspectionLocationHandler] Error:", error);
    res.status(500).json({ error: error.message });
  }
};

const VALID_HSE_RISK_LEVELS = ["LOW", "MEDIUM", "HIGH", "CRITICAL"];

/**
 * PUT /api/v1/site-inspections/:id/hse-review
 * Saves HSE safety checklist, risk level, and compliance notes.
 * Guarded by requireInspectionApprover (hse_officer, ops_manager, director, admin).
 */
export const saveHseReviewHandler = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const id = String(req.params.id);
    const inspection: any = await SiteInspection.findByPk(id);
    if (!inspection) {
      return res.status(404).json({ error: "Site inspection not found" });
    }

    const { hseChecklist, hseRiskLevel, hseNotes } = req.body;
    const updates: any = {
      hseReviewedById: user?.id || null,
      hseReviewedAt: new Date(),
    };

    if (hseChecklist && typeof hseChecklist === "object") {
      updates.hseChecklist = {
        permitVerified: Boolean(hseChecklist.permitVerified),
        ppeConfirmed: Boolean(hseChecklist.ppeConfirmed),
        hazmatChecked: Boolean(hseChecklist.hazmatChecked),
        emergencyAccessOk: Boolean(hseChecklist.emergencyAccessOk),
      };
    }

    if (hseRiskLevel !== undefined && hseRiskLevel !== null && hseRiskLevel !== "") {
      const normalized = String(hseRiskLevel).toUpperCase().trim();
      if (!VALID_HSE_RISK_LEVELS.includes(normalized)) {
        return res.status(400).json({
          error: `hseRiskLevel must be one of: ${VALID_HSE_RISK_LEVELS.join(", ")}`,
        });
      }
      updates.hseRiskLevel = normalized;
    }

    if (hseNotes !== undefined) {
      updates.hseNotes = hseNotes ? String(hseNotes).trim() : null;
    }

    await inspection.update(updates);
    res.json({
      success: true,
      message: "HSE safety review saved.",
      inspection: {
        id: inspection.id,
        hseChecklist: inspection.hseChecklist,
        hseRiskLevel: inspection.hseRiskLevel,
        hseNotes: inspection.hseNotes,
        hseReviewedById: inspection.hseReviewedById,
        hseReviewedAt: inspection.hseReviewedAt,
      },
    });
  } catch (error: any) {
    console.error("[saveHseReviewHandler] Error:", error);
    res.status(500).json({ error: error.message });
  }
};




