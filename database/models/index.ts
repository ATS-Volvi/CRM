import { DataTypes, Model, Op } from "sequelize";
import crypto from "crypto";
import { sequelize } from "../config/dbConn";

export const ALLOWED_USER_ROLES = [
  "sales_rep",
  "senior_ae",
  "manager",
  "sales_manager",
  "director",
  "admin",
  "site_manager",
  "ops_manager",
  "hse_officer",
  "technician"
] as const;

export type UserRole = (typeof ALLOWED_USER_ROLES)[number];

export class User extends Model {
  public id!: string;
  public name!: string;
  public email!: string;
  public password!: string;
  public role!: UserRole;
  public maxOpenLeads!: number;
  public maxActiveOpportunities!: number;
  public hireDate!: Date | null;
  public isAvailable!: boolean;
  public onLeave!: boolean | null;
  public delegatedUserId!: string | null;
  public managerId!: string | null;
  public department!: string | null;
  public territory!: string | null;
  public team!: string | null;
  public emailAlias!: string | null;
  public skills!: string | null;
  public status!: string | null;
  public weight!: number | null;
  public lastAssignedAt!: Date | null;
  public dedicatedEmail!: string | null;
  public dedicatedPhone!: string | null;
  public experienceYears!: number;
  public experienceTier!: string;
  public averageFirstResponseMinutes!: number;
  public slaComplianceRate!: number;
  public managerPerformanceRating!: number;
  public recentHighValueLeadCount!: number;
  public recentLeadValueAssigned!: number;
  public dealValueCutoff!: number | null;
  public maxOpenDeals!: number | null;
  public createdByUserId!: string | null;
  public phone!: string | null;
  public teamType!: string | null; // "PRESALES" | "SALES" | null
  public tier!: string | null;
  public additionalRoles!: string[] | null;
  public roleDelegationExpiresAt!: Date | null;
}

User.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true },
    password: { type: DataTypes.STRING, allowNull: false },
    role: { type: DataTypes.STRING, defaultValue: "sales_rep" },
    additionalRoles: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    roleDelegationExpiresAt: { type: DataTypes.DATE, allowNull: true },
    tier: { type: DataTypes.STRING, allowNull: true },
    maxOpenLeads: { type: DataTypes.INTEGER, defaultValue: 20 },
    maxActiveOpportunities: { type: DataTypes.INTEGER, defaultValue: 10 },
    maxOpenDeals: { type: DataTypes.INTEGER, allowNull: true },
    hireDate: { type: DataTypes.DATEONLY, allowNull: true },
    isAvailable: { type: DataTypes.BOOLEAN, defaultValue: true },
    onLeave: { type: DataTypes.BOOLEAN, defaultValue: false },
    delegatedUserId: { type: DataTypes.UUID, allowNull: true },
    managerId: { type: DataTypes.UUID, allowNull: true },
    createdByUserId: { type: DataTypes.UUID, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    teamType: { type: DataTypes.STRING, allowNull: true },
    department: { type: DataTypes.STRING, allowNull: true },
    territory: { type: DataTypes.STRING, allowNull: true },
    team: { type: DataTypes.STRING, allowNull: true },
    emailAlias: { type: DataTypes.STRING, allowNull: true },
    skills: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "Available" },
    weight: { type: DataTypes.INTEGER, defaultValue: 100 },
    lastAssignedAt: { type: DataTypes.DATE, allowNull: true },
    dedicatedEmail: { type: DataTypes.STRING, allowNull: true },
    dedicatedPhone: { type: DataTypes.STRING, allowNull: true },
    dealValueCutoff: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    experienceYears: { type: DataTypes.DECIMAL(4, 1), defaultValue: 2.0 },
    experienceTier: { type: DataTypes.STRING, defaultValue: "Sales Representative" },
    averageFirstResponseMinutes: { type: DataTypes.DECIMAL(6, 1), defaultValue: 15.0 },
    slaComplianceRate: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.95 },
    managerPerformanceRating: { type: DataTypes.DECIMAL(3, 2), defaultValue: 4.0 },
    recentHighValueLeadCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    recentLeadValueAssigned: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 }
  },
  { sequelize, modelName: "User" }
);

export class Lead extends Model {
  public id!: string;
  public firstName!: string;
  public lastName!: string;
  public company!: string;
  public email!: string | null;
  public phone!: string;
  public status!: string;
  public source!: string;
  public industry!: string;
  public assignedToId!: string | null;
  public leadScore!: number;
  public sourceDetail!: string | null;
  public rawPayload!: string | null;
  public isStrategic!: boolean | null;
  public optedOutEmail!: boolean;
  public subject!: string | null;
  public body!: string | null;
  public budgetRange!: string | null;
  public customerId!: string | null;
  public accountId!: string | null;
  public leadNumber!: string | null;
  public categoriesData!: any | null;
  public recipientEmail!: string | null;
  public assignmentMethod!: string | null;
  public assignmentType!: string | null;
  // WhatsApp tracking fields
  public lastWhatsappAt!: Date | null;
  public unreadWhatsappCount!: number;
  public whatsappPhone!: string | null;
  public communicationChannel!: string | null;
  public optedOutWhatsapp!: boolean;
  public whatsappConsentStatus!: string;
  public whatsappOptOutAt!: Date | null;
  public whatsappOptInAt!: Date | null;
  public whatsappOptOutSource!: string | null;
  public whatsappConsentSource!: string | null;

  // Temperature tracking
  public temperature!: string;
  public temperatureOverride!: boolean;
  public lastInboundAt!: Date | null;
  public responsivenessScore!: number;
  public preferredLanguage!: string | null;
  public preferredCommunicationChannel!: string | null;

  // Stage + Next Action Engine & Qualification fields
  public nextAction!: string | null;
  public nextActionDue!: Date | null;
  public qualificationData!: any | null;

  // Conversion tracking fields
  public convertedContactId!: string | null;
  public convertedAccountId!: string | null;
  public convertedDealId!: string | null;

  // Attribution tracking fields
  public campaignId!: string | null;
  public adId!: string | null;
  public sourceType!: string | null;
  public sourceChannel!: string | null;
  public sourceName!: string | null;
  public sourceEntityId!: string | null;
  public referringAccountId!: string | null;
  public firstTouchAttribution!: string | null;
  public lastTouchAttribution!: string | null;

  // Automated Lead Intake & Information Collection
  public intakeStatus!: string | null;
  public lastAutomatedIntakeMessageAt!: Date | null;
  public intakeMessageCount!: number;
  public missingFields!: any | null;
  public lastProcessedEventId!: string | null;
  public extractedRequirement!: any | null;
  // Hunter.io Company Enrichment
  public enrichmentStatus!: string | null;
  public enrichmentData!: string | null;
  public enrichedAt!: Date | null;

  public siteInspectionStatus!: string;
  public siteInspectionId!: string | null;
  public requiresSiteInspection!: boolean;
}

Lead.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    firstName: { type: DataTypes.STRING, allowNull: false },
    lastName: { type: DataTypes.STRING, allowNull: false },
    company: { type: DataTypes.STRING, allowNull: true },
    email: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "NEW" },
    source: { type: DataTypes.STRING, allowNull: true },
    industry: { type: DataTypes.STRING, allowNull: true },
    leadScore: { type: DataTypes.INTEGER, defaultValue: 50 },
    sourceDetail: { type: DataTypes.STRING, allowNull: true },
    rawPayload: { type: DataTypes.TEXT, allowNull: true },
    isStrategic: { type: DataTypes.BOOLEAN, defaultValue: false },
    optedOutEmail: { type: DataTypes.BOOLEAN, defaultValue: false },
    subject: { type: DataTypes.STRING, allowNull: true },
    body: { type: DataTypes.TEXT, allowNull: true },
    budgetRange: { type: DataTypes.STRING, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    accountId: { type: DataTypes.UUID, allowNull: true },
    leadNumber: { type: DataTypes.STRING, allowNull: true, unique: true },
    categoriesData: { type: DataTypes.JSON, allowNull: true },
    recipientEmail: { type: DataTypes.STRING, allowNull: true },
    assignmentMethod: { type: DataTypes.STRING, allowNull: true },
    assignmentType: { type: DataTypes.STRING, allowNull: true, defaultValue: "AUTOMATIC" },
    // WhatsApp tracking
    lastWhatsappAt: { type: DataTypes.DATE, allowNull: true },
    unreadWhatsappCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    whatsappPhone: { type: DataTypes.STRING, allowNull: true },
    communicationChannel: { type: DataTypes.STRING, allowNull: true, defaultValue: "email" },
    optedOutWhatsapp: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
    whatsappConsentStatus: { type: DataTypes.STRING, defaultValue: "UNSPECIFIED", allowNull: false },
    whatsappOptOutAt: { type: DataTypes.DATE, allowNull: true },
    whatsappOptInAt: { type: DataTypes.DATE, allowNull: true },
    whatsappOptOutSource: { type: DataTypes.STRING, allowNull: true },
    whatsappConsentSource: { type: DataTypes.STRING, allowNull: true },
    temperature: { type: DataTypes.STRING, defaultValue: "Warm" },
    temperatureOverride: { type: DataTypes.BOOLEAN, defaultValue: false },
    lastInboundAt: { type: DataTypes.DATE, allowNull: true },
    responsivenessScore: { type: DataTypes.INTEGER, defaultValue: 0 },
    preferredLanguage: { type: DataTypes.STRING, allowNull: true, defaultValue: "ar" },
    preferredCommunicationChannel: { type: DataTypes.STRING, allowNull: true, defaultValue: "UNSPECIFIED" },
    // Stage + Next Action Engine
    nextAction: { type: DataTypes.STRING, allowNull: true, defaultValue: "Reply to Lead" },
    nextActionDue: { type: DataTypes.DATE, allowNull: true },
    qualificationData: { type: DataTypes.JSON, allowNull: true },
    // Conversion tracking
    convertedContactId: { type: DataTypes.UUID, allowNull: true },
    convertedAccountId: { type: DataTypes.UUID, allowNull: true },
    convertedDealId: { type: DataTypes.UUID, allowNull: true },
    // Attribution tracking
    campaignId: { type: DataTypes.UUID, allowNull: true },
    adId: { type: DataTypes.UUID, allowNull: true },
    sourceType: { type: DataTypes.STRING, allowNull: true },
    sourceChannel: { type: DataTypes.STRING, allowNull: true },
    sourceName: { type: DataTypes.STRING, allowNull: true },
    sourceEntityId: { type: DataTypes.UUID, allowNull: true },
    referringAccountId: { type: DataTypes.UUID, allowNull: true },
    firstTouchAttribution: { type: DataTypes.TEXT, allowNull: true },
    lastTouchAttribution: { type: DataTypes.TEXT, allowNull: true },
    // Automated Lead Intake & Information Collection
    intakeStatus: { type: DataTypes.STRING, defaultValue: "INCOMPLETE" },
    lastAutomatedIntakeMessageAt: { type: DataTypes.DATE, allowNull: true },
    intakeMessageCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    missingFields: { type: DataTypes.JSON, allowNull: true },
    lastProcessedEventId: { type: DataTypes.STRING, allowNull: true },
    extractedRequirement: { type: DataTypes.JSON, allowNull: true },
    // Hunter.io Company Enrichment
    enrichmentStatus: { type: DataTypes.STRING(20), allowNull: true, defaultValue: "pending" },
    enrichmentData: { type: DataTypes.TEXT, allowNull: true },
    enrichedAt: { type: DataTypes.DATE, allowNull: true },
    siteInspectionStatus: { type: DataTypes.STRING, defaultValue: "NOT_REQUESTED" },
    siteInspectionId: { type: DataTypes.UUID, allowNull: true },
    requiresSiteInspection: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { 
    sequelize, 
    modelName: "Lead",
    indexes: [
      { fields: ["assignedToId"] }
    ]
  }
);

// ─── Lead → Account auto-link hook ───────────────────────────────────────────
// Fires for every Lead creation regardless of intake channel (email, WhatsApp,
// Gmail, Instagram, web form, manual). If the lead already has a customerId,
// we skip. Otherwise we find-or-create an Account by case-insensitive name
// match (company, falling back to "firstName lastName"), then link the lead.
Lead.addHook("afterCreate", "autoCreateAccount", async (lead: any) => {
  try {
    if (lead.customerId) return; // already linked — skip

    const rawName: string =
      (lead.company || "").trim() ||
      `${(lead.firstName || "").trim()} ${(lead.lastName || "").trim()}`.trim();
    if (!rawName) return;

    // Resolve Account model from the shared sequelize instance at runtime
    // (Account is registered in the same file; safe to access via sequelize.models post-init)
    const Account = sequelize.models.Account;
    const [account] = await Account.findOrCreate({
      where: sequelize.where(
        sequelize.fn("LOWER", sequelize.col("name")),
        rawName.toLowerCase()
      ),
      defaults: {
        id: crypto.randomUUID(),
        name: rawName,
        industry: lead.industry || null,
      },
    });
    // hooks: false prevents triggering any Account afterCreate hooks (avoids recursion)
    await lead.update({ customerId: (account as any).id }, { hooks: false });
  } catch (err) {
    // Non-fatal: log and continue — never block lead creation
    console.error("[afterCreate:autoCreateAccount] Failed to auto-link account:", err);
  }
});

export class PipelineStage extends Model {
  public id!: string;
  public name!: string;
  public order!: number;
}

PipelineStage.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    order: { type: DataTypes.INTEGER, allowNull: false },
  },
  { sequelize, modelName: "PipelineStage", tableName: "PipelineStages" }
);

export class LeadStageHistory extends Model {
  public id!: string;
  public leadId!: string;
  public fromStage!: string;
  public toStage!: string;
  public changedById!: string;
  public reason!: string | null;
  public transitionType!: string | null;
  public evidenceData!: string | null;
  public isVerified!: boolean;
}

LeadStageHistory.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    fromStage: { type: DataTypes.STRING, allowNull: false },
    toStage: { type: DataTypes.STRING, allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: true },
    transitionType: { type: DataTypes.STRING, defaultValue: "AUTOMATIC" },
    evidenceData: { type: DataTypes.TEXT, allowNull: true },
    isVerified: { type: DataTypes.BOOLEAN, defaultValue: true },
  },
  { sequelize, modelName: "LeadStageHistory", updatedAt: false } // Only tracks creation date
);

export class Deal extends Model {
  public id!: string;
  public name!: string;
  public amount!: number;
  public status!: string; // OPEN, WON, LOST
  public wonAt!: Date | null;
  public winningQuoteId!: string | null;
  public wonReason!: string | null;
  public lostAt!: Date | null;
  public lostBy!: string | null;
  public lossNotes!: string | null;
  public currentActivity!: string | null;
  public healthStatus!: string; // HEALTHY, AT_RISK, STALE
  public nextAction!: string | null;
  public nextActionDue!: Date | null;
  public idempotencyKeys!: string | null;
  public expectedCloseDate!: Date;
  public stageId!: string;
  public leadId!: string | null;
  public ownerId!: string;
  public recontactDate!: Date | null;
  public lossReason!: string | null;
  public competitors!: string | null;
  public probability!: number | null;
  public customerId!: string | null;
  public accountId!: string | null;
  public enteredStageAt!: Date | null;
  public lastCustomerActivityAt!: Date | null;
  public stageVerificationStatus!: string;
  public stageEvidence!: string | null;
  // Attribution tracking fields
  public campaignId!: string | null;
  public adId!: string | null;
  public sourceType!: string | null;
  public sourceChannel!: string | null;
  public sourceName!: string | null;
  public sourceEntityId!: string | null;
  public firstTouchAttribution!: string | null;
  public actualClosedAt!: Date | null;
  public originalOwnerId!: string | null;
}

Deal.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    stageId: { type: DataTypes.UUID, allowNull: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    ownerId: { type: DataTypes.UUID, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: 'OPEN', allowNull: false },
    wonAt: { type: DataTypes.DATE, allowNull: true },
    winningQuoteId: { type: DataTypes.UUID, allowNull: true },
    wonReason: { type: DataTypes.STRING, allowNull: true },
    lostAt: { type: DataTypes.DATE, allowNull: true },
    lostBy: { type: DataTypes.UUID, allowNull: true },
    lossNotes: { type: DataTypes.TEXT, allowNull: true },
    currentActivity: { type: DataTypes.STRING, allowNull: true },
    healthStatus: { type: DataTypes.STRING, defaultValue: 'HEALTHY', allowNull: false },
    nextAction: { type: DataTypes.STRING, allowNull: true },
    nextActionDue: { type: DataTypes.DATE, allowNull: true },
    idempotencyKeys: { type: DataTypes.TEXT, defaultValue: '[]' },
    expectedCloseDate: { type: DataTypes.DATE, allowNull: true },
    actualClosedAt: { type: DataTypes.DATE, allowNull: true },
    recontactDate: { type: DataTypes.DATE, allowNull: true },
    lossReason: { type: DataTypes.TEXT, allowNull: true },
    competitors: { type: DataTypes.TEXT, allowNull: true },
    probability: { type: DataTypes.INTEGER, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    accountId: { type: DataTypes.UUID, allowNull: true },
    enteredStageAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    lastCustomerActivityAt: { type: DataTypes.DATE, allowNull: true },
    stageVerificationStatus: { type: DataTypes.STRING, defaultValue: 'VERIFIED' },
    stageEvidence: { type: DataTypes.TEXT, defaultValue: '[]' },
    campaignId: { type: DataTypes.UUID, allowNull: true },
    adId: { type: DataTypes.UUID, allowNull: true },
    sourceType: { type: DataTypes.STRING, allowNull: true },
    sourceChannel: { type: DataTypes.STRING, allowNull: true },
    sourceName: { type: DataTypes.STRING, allowNull: true },
    sourceEntityId: { type: DataTypes.UUID, allowNull: true },
    firstTouchAttribution: { type: DataTypes.TEXT, allowNull: true },
    originalOwnerId: { type: DataTypes.UUID, allowNull: true },
  },
  { sequelize, modelName: "Deal" }
);

Deal.addHook("beforeSave", (deal: any) => {
  if (deal.changed("status")) {
    const s = String(deal.status || "").toUpperCase();
    if ((s === "WON" || s === "LOST") && !deal.actualClosedAt) {
      deal.actualClosedAt = deal.wonAt || deal.lostAt || new Date();
    } else if (s === "OPEN") {
      deal.actualClosedAt = null;
    }
  }
});

export class Quote extends Model {
  public id!: string;
  public dealId!: string;
  public status!: string;
  public totalAmount!: number;
  public expirationDate!: Date;
  public statusChangedAt!: Date;
  public followUpSentAt!: Date | null;
  public docusignEnvelopeId!: string | null;
  public quoteNumber!: string | null;
  public version!: number;
  public sentAt!: Date | null;
  public sentVia!: string | null;
  public viewedAt!: Date | null;
  public acceptedAt!: Date | null;
  public isFinalAgreed!: boolean;
  public publicAccessToken!: string | null;
  public publicAccessExpiresAt!: Date | null;
  public rejectionReason!: string | null;
  public rejectedByUserId!: string | null;
  public rejectedAt!: Date | null;
}

Quote.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    status: { type: DataTypes.STRING, defaultValue: "Draft" },
    totalAmount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    expirationDate: { type: DataTypes.DATE, allowNull: true },
    statusChangedAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    followUpSentAt: { type: DataTypes.DATE, allowNull: true },
    docusignEnvelopeId: { type: DataTypes.STRING, allowNull: true },
    quoteNumber: { type: DataTypes.STRING, allowNull: true },
    version: { type: DataTypes.INTEGER, defaultValue: 1 },
    sentAt: { type: DataTypes.DATE, allowNull: true },
    sentVia: { type: DataTypes.STRING, allowNull: true },
    viewedAt: { type: DataTypes.DATE, allowNull: true },
    acceptedAt: { type: DataTypes.DATE, allowNull: true },
    isFinalAgreed: { type: DataTypes.BOOLEAN, defaultValue: false },
    publicAccessToken: { type: DataTypes.STRING, allowNull: true, unique: true },
    publicAccessExpiresAt: { type: DataTypes.DATE, allowNull: true },
    rejectionReason: { type: DataTypes.TEXT, allowNull: true },
    rejectedByUserId: { type: DataTypes.UUID, allowNull: true },
    rejectedAt: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "Quote" }
);

export class PriceBookEntry extends Model {
  public id!: string;
  public sku!: string;
  public name!: string;
  public description!: string;
  public unitPrice!: number;
  public category!: string;
  public minPrice!: number | null;
  public maxPrice!: number | null;
  public segmentPricing!: string | null; // JSON String
  public startDate!: Date | null;
  public endDate!: Date | null;
}

PriceBookEntry.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    sku: { type: DataTypes.STRING, allowNull: false, unique: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    category: { type: DataTypes.STRING, allowNull: true },
    minPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    maxPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    segmentPricing: { type: DataTypes.TEXT, defaultValue: "{}" },
    startDate: { type: DataTypes.DATE, allowNull: true },
    endDate: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "PriceBookEntry" }
);

export class QuoteLineItem extends Model {
  public id!: string;
  public quoteId!: string;
  public productId!: string;
  public catalogItemId!: string | null;
  public quantity!: number;
  public unitPrice!: number;
  public discount!: number | null;
  public tax!: number | null;
  public totalPrice!: number;
  public totalAmount!: number | null;
  public isOptional!: boolean;
  public isCustom!: boolean | null;
  public customDescription!: string | null;
  public description!: string | null;
  public sortOrder!: number | null;
  public internalCostSnapshot!: number | null;
}

QuoteLineItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    catalogItemId: { type: DataTypes.UUID, allowNull: true },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    discount: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    tax: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    totalPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    totalAmount: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    isOptional: { type: DataTypes.BOOLEAN, defaultValue: false },
    isCustom: { type: DataTypes.BOOLEAN, defaultValue: false },
    customDescription: { type: DataTypes.TEXT, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    sortOrder: { type: DataTypes.INTEGER, allowNull: true },
    internalCostSnapshot: { type: DataTypes.DECIMAL(10, 2), allowNull: true }
  },
  { sequelize, modelName: "QuoteLineItem" }
);

export class QuoteDelivery extends Model {
  public id!: string;
  public quoteId!: string;
  public channel!: string;
  public recipient!: string;
  public status!: string;
  public providerMessageId!: string | null;
  public occurredAt!: Date;
  public notes!: string | null;
  public createdAt!: Date;
}

QuoteDelivery.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quoteId: { type: DataTypes.UUID, allowNull: false },
    channel: { type: DataTypes.STRING, allowNull: false },
    recipient: { type: DataTypes.STRING, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "SENT" },
    providerMessageId: { type: DataTypes.STRING, allowNull: true },
    occurredAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    notes: { type: DataTypes.TEXT, allowNull: true },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
  },
  { sequelize, modelName: "QuoteDelivery", tableName: "QuoteDeliveries", updatedAt: false }
);

export type PurchaseOrderType = "customer_po" | "supply_order";

export class PurchaseOrder extends Model {
  public id!: string;
  public quoteId!: string;
  public status!: string;
  public type!: PurchaseOrderType;
  public amount!: number;
  public poNumber!: string;
  public generatedDate!: Date;
  public salesOwnerId!: string | null;
  public assignedSupplyUserId!: string | null;
  public notes!: string | null;
  public deliveryAddress!: string | null;
  public requestedDeliveryDate!: Date | null;
}

PurchaseOrder.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quoteId: { type: DataTypes.UUID, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "Pending" },
    type: { type: DataTypes.ENUM("customer_po", "supply_order"), defaultValue: "customer_po", allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    poNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
    generatedDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    salesOwnerId: { type: DataTypes.UUID, allowNull: true },
    assignedSupplyUserId: { type: DataTypes.UUID, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    deliveryAddress: { type: DataTypes.TEXT, allowNull: true },
    requestedDeliveryDate: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "PurchaseOrder" }
);

export class Fulfillment extends Model {
  public id!: string;
  public orderId!: string;
  public status!: string;
  public priority!: string;
  public assignedTeam!: string;
  public assignedUserId!: string | null;
  public plannedStartDate!: Date | null;
  public plannedCompletionDate!: Date | null;
  public actualStartDate!: Date | null;
  public actualCompletionDate!: Date | null;
  public requestedDeliveryDate!: Date | null;
  public actualDeliveryDate!: Date | null;
  public deliveryAddress!: string | null;
  public dispatchReference!: string | null;
  public carrier!: string | null;
  public notes!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

Fulfillment.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    orderId: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "PENDING" },
    priority: { type: DataTypes.STRING, defaultValue: "MEDIUM" },
    assignedTeam: { type: DataTypes.STRING, defaultValue: "Operations / Supply" },
    assignedUserId: { type: DataTypes.UUID, allowNull: true },
    plannedStartDate: { type: DataTypes.DATE, allowNull: true },
    plannedCompletionDate: { type: DataTypes.DATE, allowNull: true },
    actualStartDate: { type: DataTypes.DATE, allowNull: true },
    actualCompletionDate: { type: DataTypes.DATE, allowNull: true },
    requestedDeliveryDate: { type: DataTypes.DATE, allowNull: true },
    actualDeliveryDate: { type: DataTypes.DATE, allowNull: true },
    deliveryAddress: { type: DataTypes.TEXT, allowNull: true },
    dispatchReference: { type: DataTypes.STRING, allowNull: true },
    carrier: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "Fulfillment", tableName: "Fulfillments" }
);

export class FulfillmentItem extends Model {
  public id!: string;
  public fulfillmentId!: string;
  public quoteLineItemId!: string | null;
  public productServiceId!: string | null;
  public description!: string;
  public quantityPlanned!: number;
  public quantityAllocated!: number;
  public quantityInProduction!: number;
  public quantityReady!: number;
  public quantityDispatched!: number;
  public quantityDelivered!: number;
  public status!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

FulfillmentItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    fulfillmentId: { type: DataTypes.UUID, allowNull: false },
    quoteLineItemId: { type: DataTypes.UUID, allowNull: true },
    productServiceId: { type: DataTypes.UUID, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: false },
    quantityPlanned: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    quantityAllocated: { type: DataTypes.INTEGER, defaultValue: 0 },
    quantityInProduction: { type: DataTypes.INTEGER, defaultValue: 0 },
    quantityReady: { type: DataTypes.INTEGER, defaultValue: 0 },
    quantityDispatched: { type: DataTypes.INTEGER, defaultValue: 0 },
    quantityDelivered: { type: DataTypes.INTEGER, defaultValue: 0 },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "PENDING" }
  },
  { sequelize, modelName: "FulfillmentItem", tableName: "FulfillmentItems" }
);

export class ApprovalRequest extends Model {
  public id!: string;
  public targetId!: string;
  public type!: string; // 'Quote', 'Deal', etc.
  public status!: string;
  public requestedById!: string;
  public approvedById!: string | null;
  public assignedApproverId!: string | null;
  public comments!: string;
}

ApprovalRequest.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    targetId: { type: DataTypes.STRING, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: "Pending" },
    assignedApproverId: { type: DataTypes.UUID, allowNull: true },
    comments: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: "ApprovalRequest" }
);

export class AssignmentRule extends Model {
  public id!: string;
  public criteria!: string;
  public assignToId!: string;
  public priority!: number;
  public isActive!: boolean;
  public ruleType!: string;
}

AssignmentRule.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    criteria: { type: DataTypes.TEXT, allowNull: false },
    priority: { type: DataTypes.INTEGER, defaultValue: 0 },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    ruleType: { type: DataTypes.STRING, defaultValue: "Round-robin" },
  },
  { sequelize, modelName: "AssignmentRule" }
);

export class Activity extends Model {
  public id!: string;
  public leadId!: string;
  public type!: string;
  public duration!: number | null;
  public outcome!: string | null;
  public notes!: string | null;
  public mentioned_user_ids!: string; // JSON string array
  public pinned!: boolean;
  public createdById!: string;
  public dueDate!: Date | null;
  public priority!: string | null;
  public isCompleted!: boolean;
  public mediaUrl!: string | null;  // WhatsApp media attachment
  public messageId!: string | null; // Meta message ID for idempotency
  public customerId!: string | null;
  public direction!: string | null; // inbound, outbound, internal
}

Activity.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    type: { 
      type: DataTypes.ENUM, 
      values: ["call", "email", "meeting", "task", "whatsapp_sms", "instagram_dm", "note", "stage_change"],
      allowNull: false 
    },
    duration: { type: DataTypes.INTEGER, allowNull: true },
    outcome: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    mentioned_user_ids: { type: DataTypes.TEXT, defaultValue: "[]" },
    pinned: { type: DataTypes.BOOLEAN, defaultValue: false },
    dueDate: { type: DataTypes.DATE, allowNull: true },
    priority: { type: DataTypes.STRING, allowNull: true },
    isCompleted: { type: DataTypes.BOOLEAN, defaultValue: false },
    mediaUrl: { type: DataTypes.STRING, allowNull: true },
    messageId: { type: DataTypes.STRING, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    direction: { type: DataTypes.ENUM("inbound", "outbound", "internal"), allowNull: true },
  },
  { 
    sequelize, 
    modelName: "Activity",
    indexes: [
      { fields: ["messageId"], unique: true, where: { messageId: { [Op.ne]: null } } }
    ]
  }
);

export class Invoice extends Model {
  public id!: string;
  public quoteId!: string;
  public status!: string; // Draft, Sent, Paid, Overdue
  public totalAmount!: number;
  public dueDate!: Date;
  public notes!: string;
  public amountPaid!: number;
  public paymentStatus!: string;
}

Invoice.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    status: { type: DataTypes.STRING, defaultValue: "Draft" },
    totalAmount: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    dueDate: { type: DataTypes.DATE, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    amountPaid: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    paymentStatus: { type: DataTypes.ENUM("unpaid", "partial", "paid", "overdue"), defaultValue: "unpaid" },
  },
  { sequelize, modelName: "Invoice" }
);

export type PaymentMethod = "bank_transfer" | "cheque" | "cash" | "card" | "other";

export class Payment extends Model {
  public id!: string;
  public invoiceId!: string;
  public amount!: number;
  public paymentDate!: Date;
  public method!: PaymentMethod;
  public reference!: string | null;
  public recordedBy!: string | null;
}

Payment.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    amount: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    paymentDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    method: { type: DataTypes.ENUM("bank_transfer", "cheque", "cash", "card", "other"), defaultValue: "bank_transfer" },
    reference: { type: DataTypes.STRING, allowNull: true },
  },
  { sequelize, modelName: "Payment" }
);

export class InvoiceLineItem extends Model {
  public id!: string;
  public invoiceId!: string;
  public productId!: string;
  public quantity!: number;
  public unitPrice!: number;
  public totalPrice!: number;
}

InvoiceLineItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quantity: { type: DataTypes.INTEGER, allowNull: false },
    unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    totalPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  },
  { sequelize, modelName: "InvoiceLineItem" }
);

export class Notification extends Model {
  public id!: string;
  public userId!: string;
  public role!: string;
  public type!: string;
  public severity!: string; // INFO, ACTION_REQUIRED, WARNING, CRITICAL
  public title!: string;
  public message!: string;
  public link!: string | null;
  public actionUrl!: string | null;
  public entityType!: string | null;
  public entityId!: string | null;
  public source!: string | null;
  public groupKey!: string | null;
  public eventId!: string | null;
  public metadata!: any | null;
  public isRead!: boolean;
  public readAt!: Date | null;
}

Notification.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: true },
    role: { type: DataTypes.STRING, defaultValue: "SALES_REP" },
    type: { type: DataTypes.STRING, allowNull: false },
    severity: { type: DataTypes.STRING, defaultValue: "INFO" },
    title: { type: DataTypes.STRING, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    link: { type: DataTypes.STRING, allowNull: true },
    actionUrl: { type: DataTypes.STRING, allowNull: true },
    entityType: { type: DataTypes.STRING, allowNull: true },
    entityId: { type: DataTypes.STRING, allowNull: true },
    source: { type: DataTypes.STRING, allowNull: true },
    groupKey: { type: DataTypes.STRING, allowNull: true },
    eventId: { type: DataTypes.STRING, allowNull: true },
    metadata: { type: DataTypes.JSON, allowNull: true },
    isRead: { type: DataTypes.BOOLEAN, defaultValue: false },
    readAt: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "Notification" }
);

export class MessageTemplate extends Model {
  public id!: string;
  public name!: string;
  public channel!: string; // email, sms, in_app, whatsapp
  public subject!: string;
  public body!: string;
  public triggerEvent!: string; // e.g. "deal_won", "lead_created", "call_summary"
  public twilioContentSid!: string | null;
  public contentVariables!: string | null;
  public language!: string | null; // "ar" or "en"
  
  // A/B Testing Fields
  public isAbTest!: boolean;
  public variantBSubject!: string | null;
  public variantBBody!: string | null;
  public variantASends!: number;
  public variantAOpens!: number;
  public variantBSends!: number;
  public variantBOpens!: number;
  public winnerVariant!: string | null;
  public isActive!: boolean;
}

MessageTemplate.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    channel: { type: DataTypes.STRING, allowNull: false, defaultValue: "email" },
    subject: { type: DataTypes.STRING, allowNull: true },
    body: { type: DataTypes.TEXT, allowNull: false },
    triggerEvent: { type: DataTypes.STRING, allowNull: true },
    twilioContentSid: { type: DataTypes.STRING, allowNull: true },
    contentVariables: { type: DataTypes.TEXT, allowNull: true },
    language: { type: DataTypes.STRING, allowNull: true, defaultValue: "ar" },
    isAbTest: { type: DataTypes.BOOLEAN, defaultValue: false },
    variantBSubject: { type: DataTypes.STRING, allowNull: true },
    variantBBody: { type: DataTypes.TEXT, allowNull: true },
    variantASends: { type: DataTypes.INTEGER, defaultValue: 0 },
    variantAOpens: { type: DataTypes.INTEGER, defaultValue: 0 },
    variantBSends: { type: DataTypes.INTEGER, defaultValue: 0 },
    variantBOpens: { type: DataTypes.INTEGER, defaultValue: 0 },
    winnerVariant: { type: DataTypes.STRING, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
  },
  { sequelize, modelName: "MessageTemplate" }
);

export class ScheduledEmail extends Model {
  public id!: string;
  public leadId!: string;
  public templateName!: string;
  public sendAfter!: Date;
  public sentAt!: Date | null;
}

ScheduledEmail.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: false },
    templateName: { type: DataTypes.STRING, allowNull: false },
    sendAfter: { type: DataTypes.DATE, allowNull: false },
    sentAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "ScheduledEmail" }
);

export class WebhookEvent extends Model {
  public id!: string;
  public source!: string;
  public payload!: string;
  public status!: string;
  public retryCount!: number;
  public errorMessage!: string | null;
}

WebhookEvent.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    source: { type: DataTypes.STRING, allowNull: false },
    payload: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: 'pending' },
    retryCount: { type: DataTypes.INTEGER, defaultValue: 0 },
    errorMessage: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: "WebhookEvent" }
);

export class WhatsAppLog extends Model {
  public id!: string;
  public timestamp!: Date;
  public level!: 'ERROR' | 'WARN' | 'INFO' | 'DEBUG';
  public category!: 'CONFIGURATION' | 'WEBHOOK_VERIFICATION' | 'INBOUND_PAYLOAD' | 'OUTBOUND_SEND' | 'DELIVERY_STATUS' | 'LEAD_ASSOCIATION' | 'API_ERROR';
  public event!: string;
  public message!: string;
  public details!: string | null;
  public phone!: string | null;
  public messageId!: string | null;
  public resolved!: boolean;
}

WhatsAppLog.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    timestamp: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    level: { type: DataTypes.STRING, defaultValue: 'INFO' },
    category: { type: DataTypes.STRING, allowNull: false },
    event: { type: DataTypes.STRING, allowNull: false },
    message: { type: DataTypes.TEXT, allowNull: false },
    details: { type: DataTypes.TEXT, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    messageId: { type: DataTypes.STRING, allowNull: true },
    resolved: { type: DataTypes.BOOLEAN, defaultValue: false },
  },
  { sequelize, modelName: "WhatsAppLog" }
);


// Define Associations
User.hasMany(Lead, { foreignKey: "assignedToId" });
Lead.belongsTo(User, { foreignKey: "assignedToId", as: "assignedTo" });

Lead.hasMany(LeadStageHistory, { foreignKey: "leadId", as: "stageHistory" });
LeadStageHistory.belongsTo(Lead, { foreignKey: "leadId" });

User.hasMany(LeadStageHistory, { foreignKey: "changedById" });
LeadStageHistory.belongsTo(User, { foreignKey: "changedById", as: "changedBy" });

PipelineStage.hasMany(Deal, { foreignKey: "stageId" });
Deal.belongsTo(PipelineStage, { foreignKey: "stageId", as: "stage" });

User.hasMany(Deal, { foreignKey: "ownerId" });
Deal.belongsTo(User, { foreignKey: "ownerId", as: "owner" });

Lead.hasMany(Deal, { foreignKey: "leadId" });
Deal.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

Deal.hasMany(Quote, { foreignKey: "dealId", as: "quotes" });
Quote.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Quote.belongsTo(User, { foreignKey: "rejectedByUserId", as: "rejectedByUser" });

Quote.hasMany(QuoteLineItem, { foreignKey: "quoteId" });
QuoteLineItem.belongsTo(Quote, { foreignKey: "quoteId", as: "quote" });

PriceBookEntry.hasMany(QuoteLineItem, { foreignKey: "productId" });
QuoteLineItem.belongsTo(PriceBookEntry, { foreignKey: "productId", as: "product" });

Quote.hasOne(PurchaseOrder, { foreignKey: "quoteId" });
PurchaseOrder.belongsTo(Quote, { foreignKey: "quoteId", as: "quote" });

User.hasMany(ApprovalRequest, { foreignKey: "requestedById", as: "requestsMade" });
ApprovalRequest.belongsTo(User, { foreignKey: "requestedById", as: "requestedBy" });

User.hasMany(ApprovalRequest, { foreignKey: "approvedById", as: "requestsApproved" });
ApprovalRequest.belongsTo(User, { foreignKey: "approvedById", as: "approvedBy" });

User.hasMany(ApprovalRequest, { foreignKey: "assignedApproverId", as: "requestsAssigned" });
ApprovalRequest.belongsTo(User, { foreignKey: "assignedApproverId", as: "assignedApprover" });

User.hasMany(AssignmentRule, { foreignKey: "assignToId" });
AssignmentRule.belongsTo(User, { foreignKey: "assignToId", as: "assignTo" });

Lead.hasMany(Activity, { foreignKey: "leadId", as: "activities" });
Activity.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

User.hasMany(Activity, { foreignKey: "createdById", as: "activitiesCreated" });
Activity.belongsTo(User, { foreignKey: "createdById", as: "createdBy" });

Quote.hasOne(Invoice, { foreignKey: "quoteId" });
Invoice.belongsTo(Quote, { foreignKey: "quoteId", as: "quote" });

Invoice.hasMany(InvoiceLineItem, { foreignKey: "invoiceId", as: "lineItems" });
InvoiceLineItem.belongsTo(Invoice, { foreignKey: "invoiceId", as: "invoice" });

Invoice.hasMany(Payment, { foreignKey: "invoiceId", as: "payments" });
Payment.belongsTo(Invoice, { foreignKey: "invoiceId", as: "invoice" });
Payment.belongsTo(User, { foreignKey: "recordedBy", as: "recordedByUser" });
User.hasMany(Payment, { foreignKey: "recordedBy", as: "recordedPayments" });

PriceBookEntry.hasMany(InvoiceLineItem, { foreignKey: "productId" });
InvoiceLineItem.belongsTo(PriceBookEntry, { foreignKey: "productId", as: "product" });

User.hasMany(Notification, { foreignKey: "userId", as: "notifications" });
Notification.belongsTo(User, { foreignKey: "userId", as: "user" });

MessageTemplate.hasMany(Notification, { foreignKey: "templateId" });
Notification.belongsTo(MessageTemplate, { foreignKey: "templateId" });

Lead.hasMany(ScheduledEmail, { foreignKey: "leadId", as: "scheduledEmails" });
ScheduledEmail.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

export class BundleTemplate extends Model {
  public id!: string;
  public name!: string;
  public description!: string | null;
}

BundleTemplate.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "BundleTemplate" }
);

export class BundleItem extends Model {
  public id!: string;
  public bundleTemplateId!: string;
  public productId!: string;
  public quantity!: number;
  public isOptional!: boolean;
}

BundleItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quantity: { type: DataTypes.INTEGER, defaultValue: 1 },
    isOptional: { type: DataTypes.BOOLEAN, defaultValue: false }
  },
  { sequelize, modelName: "BundleItem" }
);

// Define Bundle Associations
BundleTemplate.hasMany(BundleItem, { foreignKey: "bundleTemplateId", as: "items" });
BundleItem.belongsTo(BundleTemplate, { foreignKey: "bundleTemplateId" });

PriceBookEntry.hasMany(BundleItem, { foreignKey: "productId" });
BundleItem.belongsTo(PriceBookEntry, { foreignKey: "productId", as: "product" });

export class ApprovalTier extends Model {
  public id!: string;
  public name!: string;
  public thresholdValue!: number;
  public requiredRole!: string;
}

ApprovalTier.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    thresholdValue: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    requiredRole: { type: DataTypes.STRING, defaultValue: "sales_manager" }
  },
  { sequelize, modelName: "ApprovalTier" }
);

// ── Master Data BOM Hierarchy ───────────────────────────────
export class Requirement extends Model {
  public id!: string;
  public name!: string;
  public description!: string | null;
  public category!: string | null;
  public isActive!: boolean;
}

Requirement.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    category: { type: DataTypes.STRING, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "Requirement" }
);

export class LineItem extends Model {
  public id!: string;
  public requirementId!: string;
  public name!: string;
  public unit!: string;
  public description!: string | null;
  public defaultQuantity!: number;
  // Independent flat price field for rough scoping, separate from ConstructionItem rollup calculation
  public price!: number | null;
}

LineItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    requirementId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    unit: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    defaultQuantity: { type: DataTypes.DECIMAL(10, 2), defaultValue: 1.00 },
    // Independent flat price field for rough scoping, separate from ConstructionItem rollup calculation
    price: { type: DataTypes.DECIMAL(12, 2), allowNull: true, defaultValue: null }
  },
  { sequelize, modelName: "LineItem" }
);

export class ConstructionItem extends Model {
  public id!: string;
  public lineItemId!: string;
  public name!: string;
  public category!: string;
  public unit!: string;
  public quantityPerLineItem!: number;
  public unitCost!: number;
  public unitPrice!: number;
  public isActive!: boolean;
}

ConstructionItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    lineItemId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    category: { 
      type: DataTypes.ENUM, 
      values: ["material", "labor", "equipment"],
      allowNull: false 
    },
    unit: { type: DataTypes.STRING, allowNull: false },
    quantityPerLineItem: { type: DataTypes.DECIMAL(10, 4), allowNull: false },
    unitCost: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    unitPrice: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "ConstructionItem" }
);


User.hasMany(User, { foreignKey: "managerId", as: "teamMembers" });
User.belongsTo(User, { foreignKey: "managerId", as: "manager" });
User.belongsTo(User, { foreignKey: "createdByUserId", as: "createdByUser" });

Requirement.hasMany(LineItem, { foreignKey: "requirementId", as: "lineItems", onDelete: "CASCADE" });
LineItem.belongsTo(Requirement, { foreignKey: "requirementId", as: "requirement" });

LineItem.hasMany(ConstructionItem, { foreignKey: "lineItemId", as: "constructionItems", onDelete: "CASCADE" });
ConstructionItem.belongsTo(LineItem, { foreignKey: "lineItemId", as: "lineItem" });

export class Account extends Model {
  public id!: string;
  public name!: string;
  public primaryContactName!: string | null;
  public email!: string | null;
  public phone!: string | null;
  public address!: string | null;
  public industry!: string | null;
  public birthday!: string | null;
  public anniversaryDate!: string | null;
  public parentAccountId!: string | null;
  public revenue!: number | null;
  public employeeCount!: number | null;
}

Account.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    primaryContactName: { type: DataTypes.STRING, allowNull: true },
    email: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    address: { type: DataTypes.TEXT, allowNull: true },
    industry: { type: DataTypes.STRING, allowNull: true },
    birthday: { type: DataTypes.DATEONLY, allowNull: true },
    anniversaryDate: { type: DataTypes.DATEONLY, allowNull: true },
    parentAccountId: { type: DataTypes.UUID, allowNull: true },
    revenue: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    employeeCount: { type: DataTypes.INTEGER, allowNull: true }
  },
  { sequelize, modelName: "Account", tableName: "Accounts" }
);

export class Subscription extends Model {
  public id!: string;
  public accountId!: string;
  public planName!: string;
  public status!: string;
  public startDate!: Date;
  public endDate!: Date | null;
  public mrr!: number;
  public billingCycle!: string;
}

Subscription.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    accountId: { type: DataTypes.UUID, allowNull: false },
    planName: { type: DataTypes.STRING, allowNull: false },
    status: { type: DataTypes.ENUM("Active", "Past Due", "Canceled", "Trialing"), defaultValue: "Active" },
    startDate: { type: DataTypes.DATEONLY, allowNull: false },
    endDate: { type: DataTypes.DATEONLY, allowNull: true },
    mrr: { type: DataTypes.DECIMAL(15, 2), allowNull: false, defaultValue: 0 },
    billingCycle: { type: DataTypes.ENUM("Monthly", "Quarterly", "Annual"), defaultValue: "Monthly" }
  },
  { sequelize, modelName: "Subscription", tableName: "Subscriptions" }
);

// ── Coaching Notes ───────────────────────────────────────────────────────────
export class CoachingNote extends Model {
  public id!: string;
  public dealId!: string | null;
  public leadId!: string | null;
  public authorUserId!: string | null;
  public targetUserId!: string | null;
  public content!: string;
  public isRead!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

CoachingNote.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    authorUserId: { type: DataTypes.UUID, allowNull: true },
    targetUserId: { type: DataTypes.UUID, allowNull: true },
    content: { type: DataTypes.TEXT, allowNull: false },
    isRead: { type: DataTypes.BOOLEAN, defaultValue: false }
  },
  { sequelize, modelName: "CoachingNote" }
);

CoachingNote.belongsTo(User, { foreignKey: "authorUserId", as: "author" });
CoachingNote.belongsTo(User, { foreignKey: "targetUserId", as: "targetUser" });
CoachingNote.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
CoachingNote.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
User.hasMany(CoachingNote, { foreignKey: "targetUserId", as: "coachingNotes" });
User.hasMany(CoachingNote, { foreignKey: "authorUserId", as: "coachingNotesAuthored" });

export class HandoffMessage extends Model {
  public id!: string;
  public dealId!: string | null;
  public leadId!: string | null;
  public senderId!: string;
  public recipientId!: string | null;
  public message!: string;
  public isRead!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

HandoffMessage.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    senderId: { type: DataTypes.UUID, allowNull: false },
    recipientId: { type: DataTypes.UUID, allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: false },
    isRead: { type: DataTypes.BOOLEAN, defaultValue: false }
  },
  { sequelize, modelName: "HandoffMessage" }
);

HandoffMessage.belongsTo(User, { foreignKey: "senderId", as: "sender" });
HandoffMessage.belongsTo(User, { foreignKey: "recipientId", as: "recipient" });
HandoffMessage.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
HandoffMessage.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

export class LeadSource extends Model {
  public id!: string;
  public name!: string;
  public isActive!: boolean;
}

LeadSource.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "LeadSource" }
);

Account.hasMany(Lead, { foreignKey: "customerId", as: "leads" });
Lead.belongsTo(Account, { foreignKey: "customerId", as: "customer" });

// NOTE: Deal.belongsTo(Account, { foreignKey: "customerId", as: "customer" }) kept for legacy Deal data compatibility
Deal.belongsTo(Account, { foreignKey: "customerId", as: "customer" });

Account.hasMany(Activity, { foreignKey: "customerId", as: "activities" });
Activity.belongsTo(Account, { foreignKey: "customerId", as: "customer" });

export class LeadReassignmentHistory extends Model {
  public id!: string;
  public leadId!: string;
  public oldAssignedToId!: string | null;
  public newAssignedToId!: string | null;
  public changedByUserId!: string;
  public reason!: string | null;
  public createdAt!: Date;
}

LeadReassignmentHistory.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: false },
    oldAssignedToId: { type: DataTypes.UUID, allowNull: true },
    newAssignedToId: { type: DataTypes.UUID, allowNull: true },
    changedByUserId: { type: DataTypes.UUID, allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "LeadReassignmentHistory" }
);

LeadReassignmentHistory.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Lead.hasMany(LeadReassignmentHistory, { foreignKey: "leadId", as: "reassignmentHistory" });

LeadReassignmentHistory.belongsTo(User, { foreignKey: "oldAssignedToId", as: "oldAssignee" });
LeadReassignmentHistory.belongsTo(User, { foreignKey: "newAssignedToId", as: "newAssignee" });
LeadReassignmentHistory.belongsTo(User, { foreignKey: "changedByUserId", as: "changedByUser" });

export class DealReassignmentHistory extends Model {
  public id!: string;
  public dealId!: string;
  public oldOwnerId!: string | null;
  public newOwnerId!: string;
  public changedByUserId!: string;
  public assignmentType!: string;
  public dealAmountAtReassignment!: number | null;
  public exceededCutoff!: boolean;
  public exceededCapacity!: boolean;
  public reason!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

DealReassignmentHistory.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: false },
    oldOwnerId: { type: DataTypes.UUID, allowNull: true },
    newOwnerId: { type: DataTypes.UUID, allowNull: false },
    changedByUserId: { type: DataTypes.UUID, allowNull: false },
    assignmentType: { type: DataTypes.STRING, allowNull: false, defaultValue: "AUTOMATIC" },
    dealAmountAtReassignment: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    exceededCutoff: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    exceededCapacity: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    reason: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "DealReassignmentHistory", tableName: "DealReassignmentHistories" }
);

DealReassignmentHistory.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Deal.hasMany(DealReassignmentHistory, { foreignKey: "dealId", as: "reassignmentHistory" });

DealReassignmentHistory.belongsTo(User, { foreignKey: "oldOwnerId", as: "oldOwner" });
DealReassignmentHistory.belongsTo(User, { foreignKey: "newOwnerId", as: "newOwner" });
DealReassignmentHistory.belongsTo(User, { foreignKey: "changedByUserId", as: "changedByUser" });

export class DealSplit extends Model {
  public id!: string;
  public dealId!: string;
  public userId!: string;
  public splitPercentage!: number;
  public configuredByUserId!: string | null;
  public isCrossTeam!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;

  public rep?: User;
  public configuredBy?: User;
  public deal?: Deal;
}

DealSplit.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    splitPercentage: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    configuredByUserId: { type: DataTypes.UUID, allowNull: true },
    isCrossTeam: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
  },
  { sequelize, modelName: "DealSplit", tableName: "DealSplits" }
);

DealSplit.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Deal.hasMany(DealSplit, { foreignKey: "dealId", as: "splits" });

DealSplit.belongsTo(User, { foreignKey: "userId", as: "rep" });
DealSplit.belongsTo(User, { foreignKey: "configuredByUserId", as: "configuredBy" });

export class KpiTarget extends Model {
  public id!: string;
  public salespersonId!: string;
  public kpiName!: string;
  public kpiMasterId!: string | null;
  public targetValue!: number;
  public currentValue!: number;
  public frequency!: string;
  public weightage!: number;
  public effectiveDate!: Date | null;
  public expiryDate!: Date | null;
  public notes!: string | null;
  public createdBy!: string | null;
  public status!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

KpiTarget.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    salespersonId: { type: DataTypes.UUID, allowNull: false },
    kpiName: { type: DataTypes.STRING, allowNull: false },
    kpiMasterId: { type: DataTypes.UUID, allowNull: true, defaultValue: null },
    targetValue: { type: DataTypes.FLOAT, defaultValue: 0 },
    currentValue: { type: DataTypes.FLOAT, defaultValue: 0 },
    frequency: { type: DataTypes.STRING, defaultValue: "monthly" },
    weightage: { type: DataTypes.INTEGER, defaultValue: 10 },
    effectiveDate: { type: DataTypes.DATE, allowNull: true },
    expiryDate: { type: DataTypes.DATE, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    createdBy: { type: DataTypes.UUID, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "Active" }
  },
  { sequelize, modelName: "KpiTarget" }
);

export class KpiTargetHistory extends Model {
  public id!: string;
  public kpiTargetId!: string;
  public oldValue!: number;
  public newValue!: number;
  public changedBy!: string;
  public changeDate!: Date;
  public reason!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

KpiTargetHistory.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    kpiTargetId: { type: DataTypes.UUID, allowNull: false },
    oldValue: { type: DataTypes.FLOAT, defaultValue: 0 },
    newValue: { type: DataTypes.FLOAT, defaultValue: 0 },
    changedBy: { type: DataTypes.UUID, allowNull: false },
    changeDate: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    reason: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "KpiTargetHistory" }
);

User.hasMany(KpiTarget, { foreignKey: "salespersonId", as: "kpiTargets" });
KpiTarget.belongsTo(User, { foreignKey: "salespersonId", as: "salesperson" });

KpiTarget.hasMany(KpiTargetHistory, { foreignKey: "kpiTargetId", as: "history" });
KpiTargetHistory.belongsTo(KpiTarget, { foreignKey: "kpiTargetId", as: "kpiTarget" });

KpiTargetHistory.belongsTo(User, { foreignKey: "changedBy", as: "changedByUser" });

export class KpiMaster extends Model {
  public id!: string;
  public name!: string;
  public category!: string;
  public targetValue!: number;
  public frequency!: string;
  public weightage!: number;
  public isActive!: boolean;
  /** null = global KPI visible to all teams; set = owned by that manager's team */
  public teamLeadId!: string | null;
}

KpiMaster.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: false },
    targetValue: { type: DataTypes.FLOAT, defaultValue: 0 },
    frequency: { type: DataTypes.STRING, defaultValue: "monthly" },
    weightage: { type: DataTypes.INTEGER, defaultValue: 10 },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    teamLeadId: { type: DataTypes.UUID, allowNull: true, defaultValue: null },
  },
  { sequelize, modelName: "KpiMaster" }
);

// Team-lead scoping association
KpiMaster.belongsTo(User, { foreignKey: "teamLeadId", as: "teamLead" });
User.hasMany(KpiMaster, { foreignKey: "teamLeadId", as: "teamKpis" });

// KpiTarget <-> KpiMaster link association
KpiTarget.belongsTo(KpiMaster, { foreignKey: "kpiMasterId", as: "master" });
KpiMaster.hasMany(KpiTarget, { foreignKey: "kpiMasterId", as: "targets" });
export class GmailConfig extends Model {
  public id!: string;
  public connectedEmail!: string;
  public encryptedRefreshToken!: string;
  public lastSyncedAt!: Date | null;
}

GmailConfig.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    connectedEmail: { type: DataTypes.STRING, allowNull: false },
    encryptedRefreshToken: { type: DataTypes.TEXT, allowNull: false },
    lastSyncedAt: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "GmailConfig" }
);

export class Task extends Model {
  public id!: string;
  public title!: string;
  public description!: string | null;
  public priority!: string;
  public dueDate!: Date | null;
  public reminderDate!: Date | null;
  public status!: string;
  public ownerId!: string | null;
  public leadId!: string | null;
  public customerId!: string | null;
}

Task.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    title: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    priority: { type: DataTypes.STRING, defaultValue: "Medium" },
    dueDate: { type: DataTypes.DATE, allowNull: true },
    reminderDate: { type: DataTypes.DATE, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "Pending" },
    ownerId: { type: DataTypes.UUID, allowNull: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true }
  },
  { sequelize, modelName: "Task" }
);

export class CallLog extends Model {
  public id!: string;
  public leadId!: string | null;
  public customerId!: string | null;
  public userId!: string | null;
  public direction!: string;
  public durationSeconds!: number;
  public outcome!: string | null;
  public notes!: string | null;
  public followUpDate!: Date | null;
  public recordingUrl!: string | null;
}

CallLog.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    userId: { type: DataTypes.UUID, allowNull: true },
    direction: { type: DataTypes.STRING, defaultValue: "Outbound" },
    durationSeconds: { type: DataTypes.INTEGER, defaultValue: 0 },
    outcome: { type: DataTypes.STRING, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    followUpDate: { type: DataTypes.DATE, allowNull: true },
    recordingUrl: { type: DataTypes.STRING, allowNull: true }
  },
  { sequelize, modelName: "CallLog" }
);

export class CrmDocument extends Model {
  public id!: string;
  public leadId!: string | null;
  public customerId!: string | null;
  public uploadedById!: string | null;
  public name!: string;
  public fileType!: string | null;
  public fileSize!: number;
  public fileUrl!: string;
  public version!: string;
}

CrmDocument.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    uploadedById: { type: DataTypes.UUID, allowNull: true },
    name: { type: DataTypes.STRING, allowNull: false },
    fileType: { type: DataTypes.STRING, allowNull: true },
    fileSize: { type: DataTypes.INTEGER, defaultValue: 0 },
    fileUrl: { type: DataTypes.STRING, allowNull: false },
    version: { type: DataTypes.STRING, defaultValue: "1.0" }
  },
  { sequelize, modelName: "Document" }
);

export class Meeting extends Model {
  public id!: string;
  public title!: string;
  public date!: string;
  public time!: string;
  public attendees!: string | null;
  public location!: string | null;
  public videoLink!: string | null;
  public agenda!: string | null;
  public notes!: string | null;
  public outcome!: string | null;
  public leadId!: string | null;
  public customerId!: string | null;
  public organizerId!: string | null;
}

Meeting.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    title: { type: DataTypes.STRING, allowNull: false },
    date: { type: DataTypes.STRING, allowNull: false },
    time: { type: DataTypes.STRING, allowNull: false },
    attendees: { type: DataTypes.STRING, allowNull: true },
    location: { type: DataTypes.STRING, allowNull: true },
    videoLink: { type: DataTypes.STRING, allowNull: true },
    agenda: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    outcome: { type: DataTypes.STRING, allowNull: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    organizerId: { type: DataTypes.UUID, allowNull: true }
  },
  { sequelize, modelName: "Meeting" }
);

export class EmailMessage extends Model {
  public id!: string;
  public leadId!: string | null;
  public customerId!: string | null;
  public senderId!: string | null;
  public toEmail!: string;
  public subject!: string;
  public body!: string;
  public status!: string;
  public scheduledAt!: Date | null;
  public openedAt!: Date | null;
  public clickedAt!: Date | null;
}

EmailMessage.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    customerId: { type: DataTypes.UUID, allowNull: true },
    senderId: { type: DataTypes.UUID, allowNull: true },
    toEmail: { type: DataTypes.STRING, allowNull: false },
    subject: { type: DataTypes.STRING, allowNull: false },
    body: { type: DataTypes.TEXT, allowNull: false },
    status: { type: DataTypes.STRING, defaultValue: "Sent" },
    scheduledAt: { type: DataTypes.DATE, allowNull: true },
    openedAt: { type: DataTypes.DATE, allowNull: true },
    clickedAt: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "EmailMessage" }
);

export class AutomationRule extends Model {
  public id!: string;
  public name!: string;
  public triggerType!: string;
  public triggerCondition!: any;
  public actionType!: string;
  public actionConfig!: any;
  public isActive!: boolean;
}

AutomationRule.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    triggerType: { type: DataTypes.STRING, allowNull: false },
    triggerCondition: { type: DataTypes.JSON, allowNull: true },
    actionType: { type: DataTypes.STRING, allowNull: false },
    actionConfig: { type: DataTypes.JSON, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "AutomationRule" }
);

export class DealMilestone extends Model {
  public id!: string;
  public dealId!: string;
  public name!: string;
  public order!: number;
  public isCompleted!: boolean;
  public completedAt!: Date | null;
  public dueDate!: Date | null;
}

DealMilestone.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    order: { type: DataTypes.INTEGER, defaultValue: 1 },
    isCompleted: { type: DataTypes.BOOLEAN, defaultValue: false },
    completedAt: { type: DataTypes.DATE, allowNull: true },
    dueDate: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "DealMilestone" }
);

Account.hasMany(Activity, { foreignKey: "customerId", as: "customerActivities" });
export class Contact extends Model {
  public id!: string;
  public accountId!: string;
  public firstName!: string | null;
  public lastName!: string | null;
  public email!: string | null;
  public phone!: string | null;
  public whatsappNumber!: string | null;
  public preferredCommunicationChannel!: string | null;
  public emailVerified!: boolean;
  public whatsappVerified!: boolean;
  public role!: string | null;
  public sourceChannel!: string | null;
  public optedOutWhatsapp!: boolean;
  public whatsappConsentStatus!: string;
  public whatsappOptOutAt!: Date | null;
  public whatsappOptInAt!: Date | null;
  public whatsappConsentSource!: string | null;
  public createdAt!: Date;
}
Contact.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  accountId: { type: DataTypes.UUID, allowNull: false },
  firstName: { type: DataTypes.STRING, allowNull: true },
  lastName: { type: DataTypes.STRING, allowNull: true },
  email: { type: DataTypes.STRING, allowNull: true },
  phone: { type: DataTypes.STRING, allowNull: true },
  whatsappNumber: { type: DataTypes.STRING, allowNull: true },
  preferredCommunicationChannel: { type: DataTypes.STRING, allowNull: true, defaultValue: "UNSPECIFIED" },
  emailVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
  whatsappVerified: { type: DataTypes.BOOLEAN, defaultValue: false },
  role: { type: DataTypes.STRING, allowNull: true },
  sourceChannel: { type: DataTypes.STRING, allowNull: true },
  optedOutWhatsapp: { type: DataTypes.BOOLEAN, defaultValue: false, allowNull: false },
  whatsappConsentStatus: { type: DataTypes.STRING, defaultValue: "UNSPECIFIED", allowNull: false },
  whatsappOptOutAt: { type: DataTypes.DATE, allowNull: true },
  whatsappOptInAt: { type: DataTypes.DATE, allowNull: true },
  whatsappConsentSource: { type: DataTypes.STRING, allowNull: true },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { sequelize, modelName: "Contact", tableName: "Contacts", updatedAt: false });

export class DealContact extends Model {
  public id!: string;
  public dealId!: string;
  public contactId!: string;
  public role!: string | null;
  public isPrimary!: boolean;
  public createdAt!: Date;
}
DealContact.init({
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  dealId: { type: DataTypes.UUID, allowNull: false },
  contactId: { type: DataTypes.UUID, allowNull: false },
  role: { type: DataTypes.STRING, allowNull: true },
  isPrimary: { type: DataTypes.BOOLEAN, defaultValue: false },
  createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
}, { sequelize, modelName: "DealContact", tableName: "DealContacts", updatedAt: false });

// New Salesforce Relationships
Account.hasMany(Contact, { foreignKey: "accountId", as: "contacts" });
Contact.belongsTo(Account, { foreignKey: "accountId", as: "account" });

Account.hasMany(Deal, { foreignKey: "accountId", as: "deals" });
Deal.belongsTo(Account, { foreignKey: "accountId", as: "account" });

Deal.belongsToMany(Contact, { through: DealContact, foreignKey: "dealId", as: "dealContacts" });
Contact.belongsToMany(Deal, { through: DealContact, foreignKey: "contactId", as: "contactDeals" });

Quote.hasMany(QuoteDelivery, { foreignKey: "quoteId", as: "deliveries" });
QuoteDelivery.belongsTo(Quote, { foreignKey: "quoteId", as: "quote" });

// Associations
Task.belongsTo(User, { foreignKey: "ownerId", as: "owner" });
Task.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Task.belongsTo(Account, { foreignKey: "customerId", as: "customer" });

CallLog.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
CallLog.belongsTo(Account, { foreignKey: "customerId", as: "customer" });
CallLog.belongsTo(User, { foreignKey: "userId", as: "user" });

CrmDocument.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
CrmDocument.belongsTo(Account, { foreignKey: "customerId", as: "customer" });
CrmDocument.belongsTo(User, { foreignKey: "uploadedById", as: "uploadedBy" });

Meeting.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Meeting.belongsTo(Account, { foreignKey: "customerId", as: "customer" });
Meeting.belongsTo(User, { foreignKey: "organizerId", as: "organizer" });

EmailMessage.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
EmailMessage.belongsTo(Account, { foreignKey: "customerId", as: "customer" });
EmailMessage.belongsTo(User, { foreignKey: "senderId", as: "sender" });

export class Asset extends Model {
  public id!: string;
  public name!: string;
  public type!: string;
  public serialNumber!: string | null;
  public status!: string;
  public condition!: string;
  public customerId!: string | null;
  public dealId!: string | null;
  public deployedAt!: Date | null;
  public expectedReturnDate!: Date | null;
  public notes!: string | null;
}

Asset.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: true },
    serialNumber: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, defaultValue: "Available" },
    condition: { type: DataTypes.STRING, defaultValue: "New" },
    customerId: { type: DataTypes.UUID, allowNull: true },
    dealId: { type: DataTypes.UUID, allowNull: true },
    deployedAt: { type: DataTypes.DATE, allowNull: true },
    expectedReturnDate: { type: DataTypes.DATE, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    assetNumber: { type: DataTypes.STRING, allowNull: true },
    modelNumber: { type: DataTypes.STRING, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    location: { type: DataTypes.STRING, allowNull: true },
    installationDate: { type: DataTypes.DATE, allowNull: true },
    commissionDate: { type: DataTypes.DATE, allowNull: true },
    warrantyStart: { type: DataTypes.DATE, allowNull: true },
    warrantyEnd: { type: DataTypes.DATE, allowNull: true },
    purchaseDate: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "Asset" }
);

export type SupportTicketStatus = "open" | "in_progress" | "resolved" | "closed";
export type SupportTicketCategory = "issue" | "maintenance" | "other";

export class SupportTicket extends Model {
  public id!: string;
  public accountId!: string;
  public assetId!: string | null;
  public raisedBy!: string | null;
  public status!: SupportTicketStatus;
  public category!: SupportTicketCategory;
  public description!: string | null;
  public resolvedAt!: Date | null;
}

SupportTicket.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    status: { type: DataTypes.ENUM("open", "in_progress", "resolved", "closed"), defaultValue: "open" },
    category: { type: DataTypes.ENUM("issue", "maintenance", "other"), defaultValue: "issue" },
    description: { type: DataTypes.TEXT, allowNull: true },
    resolvedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "SupportTicket" }
);

export class AssetStatusHistory extends Model {
  public id!: string;
  public assetId!: string;
  public previousStatus!: string | null;
  public newStatus!: string | null;
  public previousCondition!: string | null;
  public newCondition!: string | null;
  public changedById!: string | null;
  public notes!: string | null;
  public createdAt!: Date;
}

AssetStatusHistory.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    assetId: { type: DataTypes.UUID, allowNull: false },
    previousStatus: { type: DataTypes.STRING, allowNull: true },
    newStatus: { type: DataTypes.STRING, allowNull: true },
    previousCondition: { type: DataTypes.STRING, allowNull: true },
    newCondition: { type: DataTypes.STRING, allowNull: true },
    changedById: { type: DataTypes.UUID, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: "AssetStatusHistory", updatedAt: false }
);

// Asset Associations
Asset.belongsTo(Account, { foreignKey: "customerId", as: "customer" });
Account.hasMany(Asset, { foreignKey: "customerId", as: "assets" });

Asset.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Deal.hasMany(Asset, { foreignKey: "dealId", as: "assets" });

Asset.hasMany(AssetStatusHistory, { foreignKey: "assetId", as: "statusHistory" });
AssetStatusHistory.belongsTo(Asset, { foreignKey: "assetId", as: "asset" });

AssetStatusHistory.belongsTo(User, { foreignKey: "changedById", as: "changedBy" });
User.hasMany(AssetStatusHistory, { foreignKey: "changedById", as: "assetStatusChanges" });

SupportTicket.belongsTo(Account, { foreignKey: "accountId", as: "account" });
Account.hasMany(SupportTicket, { foreignKey: "accountId", as: "supportTickets" });

SupportTicket.belongsTo(Asset, { foreignKey: "assetId", as: "asset" });
Asset.hasMany(SupportTicket, { foreignKey: "assetId", as: "supportTickets" });

SupportTicket.belongsTo(User, { foreignKey: "raisedBy", as: "raisedByUser" });
User.hasMany(SupportTicket, { foreignKey: "raisedBy", as: "supportTicketsRaised" });

// ─── Field Service Models & Associations ──────────────────────────────────────

export type WorkOrderStatus = "New" | "In Progress" | "On Hold" | "Completed" | "Cannot Complete" | "Closed" | "Canceled" | string;
export type WorkOrderPriority = "Low" | "Medium" | "High" | "Critical" | string;
export type ServiceAppointmentStatus = "New" | "Scheduled" | "Dispatched" | "In Progress" | "Completed" | "Cannot Complete" | "Canceled" | string;

export class ServiceResource extends Model {
  public id!: string;
  public name!: string;
  public resourceType!: string;
  public userId!: string | null;
  public description!: string | null;
  public isActive!: boolean;
  public location!: string | null;
  public coverageLocations!: string[];
  public skills!: string[];
  public experienceYearsWithCompany!: number;
  public previousExperience!: string | null;
  public certifications!: string[];
  public attendanceStatus!: "On Duty" | "On Leave" | "Off Shift" | string;
  public email!: string | null;
  public phone!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

ServiceResource.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    resourceType: { type: DataTypes.STRING, allowNull: false, defaultValue: "Technician" },
    userId: { type: DataTypes.UUID, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true },
    location: { type: DataTypes.STRING, allowNull: true },
    coverageLocations: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    skills: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    experienceYearsWithCompany: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    previousExperience: { type: DataTypes.TEXT, allowNull: true },
    certifications: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    attendanceStatus: { type: DataTypes.STRING, allowNull: false, defaultValue: "On Duty" },
    email: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
  },
  { sequelize, modelName: "ServiceResource", tableName: "ServiceResources" }
);

export class WorkOrder extends Model {
  public id!: string;
  public workOrderNumber!: string | null;
  public workOrderType!: "Installation" | "Repair" | "Maintenance" | "Return" | string;
  public status!: WorkOrderStatus;
  public priority!: WorkOrderPriority;
  public subject!: string | null;
  public description!: string | null;
  public accountId!: string | null;
  public contactId!: string | null;
  public dealId!: string | null;
  public assetId!: string | null;
  public supportTicketId!: string | null;
  public ownerId!: string | null;
  public startDate!: Date | null;
  public endDate!: Date | null;
  public duration!: number | null;
  public durationInHours!: number | null;
  public subtotal!: number;
  public totalPrice!: number;
  public tax!: number;
  public grandTotal!: number;
  public street!: string | null;
  public city!: string | null;
  public state!: string | null;
  public postalCode!: string | null;
  public country!: string | null;
  public latitude!: number | null;
  public longitude!: number | null;
  public alternatePhone!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

WorkOrder.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    workOrderNumber: { type: DataTypes.STRING, allowNull: true },
    workOrderType: { type: DataTypes.STRING, allowNull: false, defaultValue: "Installation" },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "New" },
    priority: { type: DataTypes.STRING, allowNull: false, defaultValue: "Medium" },
    subject: { type: DataTypes.STRING, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    accountId: { type: DataTypes.UUID, allowNull: true },
    contactId: { type: DataTypes.UUID, allowNull: true },
    dealId: { type: DataTypes.UUID, allowNull: true },
    assetId: { type: DataTypes.UUID, allowNull: true },
    supportTicketId: { type: DataTypes.UUID, allowNull: true },
    ownerId: { type: DataTypes.UUID, allowNull: true },
    startDate: { type: DataTypes.DATE, allowNull: true },
    endDate: { type: DataTypes.DATE, allowNull: true },
    duration: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    durationInHours: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    subtotal: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    totalPrice: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    tax: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    grandTotal: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    street: { type: DataTypes.TEXT, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    state: { type: DataTypes.STRING, allowNull: true },
    postalCode: { type: DataTypes.STRING, allowNull: true },
    country: { type: DataTypes.STRING, allowNull: true },
    latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    alternatePhone: { type: DataTypes.STRING, allowNull: true },
  },
  { sequelize, modelName: "WorkOrder", tableName: "WorkOrders" }
);

export class WorkOrderLineItem extends Model {
  public id!: string;
  public workOrderId!: string;
  public lineItemNumber!: string | null;
  public status!: WorkOrderStatus;
  public description!: string | null;
  public assetId!: string | null;
  public priceBookEntryId!: string | null;
  public quantity!: number;
  public unitPrice!: number;
  public totalPrice!: number;
  public startDate!: Date | null;
  public endDate!: Date | null;
  public duration!: number | null;
  public durationInHours!: number | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

WorkOrderLineItem.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    workOrderId: { type: DataTypes.UUID, allowNull: false },
    lineItemNumber: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "New" },
    description: { type: DataTypes.TEXT, allowNull: true },
    assetId: { type: DataTypes.UUID, allowNull: true },
    priceBookEntryId: { type: DataTypes.UUID, allowNull: true },
    quantity: { type: DataTypes.DECIMAL(10, 2), defaultValue: 1 },
    unitPrice: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    totalPrice: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    startDate: { type: DataTypes.DATE, allowNull: true },
    endDate: { type: DataTypes.DATE, allowNull: true },
    duration: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    durationInHours: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
  },
  { sequelize, modelName: "WorkOrderLineItem", tableName: "WorkOrderLineItems" }
);

export class ServiceAppointment extends Model {
  public id!: string;
  public appointmentNumber!: string | null;
  public parentRecordId!: string | null;
  public workOrderId!: string | null;
  public workOrderLineItemId!: string | null;
  public serviceResourceId!: string | null;
  public contactId!: string | null;
  public accountId!: string | null;
  public status!: ServiceAppointmentStatus;
  public earliestStartTime!: Date | null;
  public dueDate!: Date | null;
  public scheduledStartTime!: Date | null;
  public scheduledEndTime!: Date | null;
  public actualStartTime!: Date | null;
  public actualEndTime!: Date | null;
  public actualDuration!: number | null;
  public duration!: number | null;
  public durationInHours!: number | null;
  public subject!: string | null;
  public description!: string | null;
  public street!: string | null;
  public city!: string | null;
  public state!: string | null;
  public postalCode!: string | null;
  public country!: string | null;
  public latitude!: number | null;
  public longitude!: number | null;
  public completionNotes!: string | null;
  public completionPhotos!: Array<{ dataUrl: string; fileName: string; takenAt: string }> | null;
  public customerSignature!: string | null;
  public signedByName!: string | null;
  public checkInLat!: number | null;
  public checkInLng!: number | null;
  public checkOutLat!: number | null;
  public checkOutLng!: number | null;
  public statusReason!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

ServiceAppointment.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    appointmentNumber: { type: DataTypes.STRING, allowNull: true },
    parentRecordId: { type: DataTypes.UUID, allowNull: true },
    workOrderId: { type: DataTypes.UUID, allowNull: true },
    workOrderLineItemId: { type: DataTypes.UUID, allowNull: true },
    serviceResourceId: { type: DataTypes.UUID, allowNull: true },
    contactId: { type: DataTypes.UUID, allowNull: true },
    accountId: { type: DataTypes.UUID, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "New" },
    earliestStartTime: { type: DataTypes.DATE, allowNull: true },
    dueDate: { type: DataTypes.DATE, allowNull: true },
    scheduledStartTime: { type: DataTypes.DATE, allowNull: true },
    scheduledEndTime: { type: DataTypes.DATE, allowNull: true },
    actualStartTime: { type: DataTypes.DATE, allowNull: true },
    actualEndTime: { type: DataTypes.DATE, allowNull: true },
    actualDuration: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    duration: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    durationInHours: { type: DataTypes.DECIMAL(10, 2), allowNull: true },
    subject: { type: DataTypes.STRING, allowNull: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    street: { type: DataTypes.TEXT, allowNull: true },
    city: { type: DataTypes.STRING, allowNull: true },
    state: { type: DataTypes.STRING, allowNull: true },
    postalCode: { type: DataTypes.STRING, allowNull: true },
    country: { type: DataTypes.STRING, allowNull: true },
    latitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    longitude: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    completionNotes: { type: DataTypes.TEXT, allowNull: true },
    completionPhotos: { type: DataTypes.JSON, allowNull: true, defaultValue: [] },
    customerSignature: { type: DataTypes.TEXT, allowNull: true },
    signedByName: { type: DataTypes.STRING, allowNull: true },
    checkInLat: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    checkInLng: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    checkOutLat: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    checkOutLng: { type: DataTypes.DECIMAL(9, 6), allowNull: true },
    statusReason: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: "ServiceAppointment", tableName: "ServiceAppointments" }
);

// WorkOrder Associations
WorkOrder.belongsTo(Account, { foreignKey: "accountId", as: "account" });
Account.hasMany(WorkOrder, { foreignKey: "accountId", as: "workOrders" });

WorkOrder.belongsTo(Contact, { foreignKey: "contactId", as: "contact" });
Contact.hasMany(WorkOrder, { foreignKey: "contactId", as: "workOrders" });

WorkOrder.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Deal.hasMany(WorkOrder, { foreignKey: "dealId", as: "workOrders" });

WorkOrder.belongsTo(Asset, { foreignKey: "assetId", as: "asset" });
Asset.hasMany(WorkOrder, { foreignKey: "assetId", as: "workOrders" });

WorkOrder.belongsTo(SupportTicket, { foreignKey: "supportTicketId", as: "supportTicket" });
SupportTicket.hasMany(WorkOrder, { foreignKey: "supportTicketId", as: "workOrders" });

WorkOrder.belongsTo(User, { foreignKey: "ownerId", as: "owner" });
User.hasMany(WorkOrder, { foreignKey: "ownerId", as: "ownedWorkOrders" });

WorkOrder.hasMany(WorkOrderLineItem, { foreignKey: "workOrderId", as: "lineItems" });
WorkOrderLineItem.belongsTo(WorkOrder, { foreignKey: "workOrderId", as: "workOrder" });

WorkOrderLineItem.belongsTo(Asset, { foreignKey: "assetId", as: "asset" });
Asset.hasMany(WorkOrderLineItem, { foreignKey: "assetId", as: "workOrderLineItems" });

WorkOrderLineItem.belongsTo(PriceBookEntry, { foreignKey: "priceBookEntryId", as: "priceBookEntry" });
PriceBookEntry.hasMany(WorkOrderLineItem, { foreignKey: "priceBookEntryId", as: "workOrderLineItems" });

// ServiceResource Associations
ServiceResource.belongsTo(User, { foreignKey: "userId", as: "user" });
User.hasOne(ServiceResource, { foreignKey: "userId", as: "serviceResource" });

ServiceResource.hasMany(ServiceAppointment, { foreignKey: "serviceResourceId", as: "serviceAppointments" });
ServiceAppointment.belongsTo(ServiceResource, { foreignKey: "serviceResourceId", as: "serviceResource" });

// ServiceAppointment Associations
WorkOrder.hasMany(ServiceAppointment, { foreignKey: "workOrderId", as: "serviceAppointments" });
ServiceAppointment.belongsTo(WorkOrder, { foreignKey: "workOrderId", as: "workOrder" });

WorkOrderLineItem.hasMany(ServiceAppointment, { foreignKey: "workOrderLineItemId", as: "serviceAppointments" });
ServiceAppointment.belongsTo(WorkOrderLineItem, { foreignKey: "workOrderLineItemId", as: "workOrderLineItem" });

ServiceAppointment.belongsTo(Account, { foreignKey: "accountId", as: "account" });
Account.hasMany(ServiceAppointment, { foreignKey: "accountId", as: "serviceAppointments" });

ServiceAppointment.belongsTo(Contact, { foreignKey: "contactId", as: "contact" });
Contact.hasMany(ServiceAppointment, { foreignKey: "contactId", as: "serviceAppointments" });

export class ResourceAbsence extends Model {
  public id!: string;
  public serviceResourceId!: string;
  public type!: "Vacation" | "Sick" | "Personal" | "Training" | string;
  public startDate!: Date;
  public endDate!: Date;
  public reason!: string | null;
  public status!: "Approved" | "Pending" | "Rejected" | string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

ResourceAbsence.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    serviceResourceId: { type: DataTypes.UUID, allowNull: false },
    type: { type: DataTypes.STRING, allowNull: false, defaultValue: "Vacation" },
    startDate: { type: DataTypes.DATE, allowNull: false },
    endDate: { type: DataTypes.DATE, allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "Approved" },
  },
  { sequelize, modelName: "ResourceAbsence", tableName: "ResourceAbsences" }
);

ServiceResource.hasMany(ResourceAbsence, { foreignKey: "serviceResourceId", as: "absences" });
ResourceAbsence.belongsTo(ServiceResource, { foreignKey: "serviceResourceId", as: "serviceResource" });

export class WorkOrderNotification extends Model {
  public id!: string;
  public workOrderId!: string;
  public appointmentId!: string | null;
  public type!: string;
  public recipientEmail!: string | null;
  public recipientSource!: string | null;
  public status!: "Pending" | "Sent" | "Failed" | "Skipped" | "DryRun" | "Processing";
  public skipReason!: string | null;
  public dedupeKey!: string;
  public attempts!: number;
  public lastError!: string | null;
  public scheduledFor!: Date | null;
  public sentAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

WorkOrderNotification.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    workOrderId: { type: DataTypes.UUID, allowNull: false },
    appointmentId: { type: DataTypes.UUID, allowNull: true },
    type: { type: DataTypes.STRING, allowNull: false },
    recipientEmail: { type: DataTypes.STRING, allowNull: true },
    recipientSource: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "Pending" },
    skipReason: { type: DataTypes.STRING, allowNull: true },
    dedupeKey: { type: DataTypes.STRING, allowNull: false, unique: true },
    attempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    lastError: { type: DataTypes.TEXT, allowNull: true },
    scheduledFor: { type: DataTypes.DATE, allowNull: true },
    sentAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "WorkOrderNotification", tableName: "WorkOrderNotifications" }
);

export class WorkOrderFeedback extends Model {
  public id!: string;
  public workOrderId!: string;
  public appointmentId!: string | null;
  public serviceResourceId!: string | null;
  public rating!: number | null;
  public comment!: string | null;
  public tokenHash!: string;
  public tokenVersion!: number;
  public tokenExpiresAt!: Date;
  public submittedAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

WorkOrderFeedback.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    workOrderId: { type: DataTypes.UUID, allowNull: false },
    appointmentId: { type: DataTypes.UUID, allowNull: true },
    serviceResourceId: { type: DataTypes.UUID, allowNull: true },
    rating: { type: DataTypes.INTEGER, allowNull: true },
    comment: { type: DataTypes.TEXT, allowNull: true },
    tokenHash: { type: DataTypes.STRING, allowNull: false, unique: true },
    tokenVersion: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    tokenExpiresAt: { type: DataTypes.DATE, allowNull: false },
    submittedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "WorkOrderFeedback", tableName: "WorkOrderFeedback" }
);

// Associations for WorkOrderNotification & WorkOrderFeedback
WorkOrder.hasMany(WorkOrderNotification, { foreignKey: "workOrderId", as: "notifications" });
WorkOrderNotification.belongsTo(WorkOrder, { foreignKey: "workOrderId", as: "workOrder" });

ServiceAppointment.hasMany(WorkOrderNotification, { foreignKey: "appointmentId", as: "notifications" });
WorkOrderNotification.belongsTo(ServiceAppointment, { foreignKey: "appointmentId", as: "appointment" });

WorkOrder.hasMany(WorkOrderFeedback, { foreignKey: "workOrderId", as: "feedbacks" });
WorkOrderFeedback.belongsTo(WorkOrder, { foreignKey: "workOrderId", as: "workOrder" });

ServiceResource.hasMany(WorkOrderFeedback, { foreignKey: "serviceResourceId", as: "feedbacks" });
WorkOrderFeedback.belongsTo(ServiceResource, { foreignKey: "serviceResourceId", as: "serviceResource" });

ServiceAppointment.hasMany(WorkOrderFeedback, { foreignKey: "appointmentId", as: "feedbacks" });
WorkOrderFeedback.belongsTo(ServiceAppointment, { foreignKey: "appointmentId", as: "appointment" });

export class EmailSuppression extends Model {
  public id!: string;
  public email!: string;
  public reason!: string | null;
  public source!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

EmailSuppression.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    email: {
      type: DataTypes.STRING,
      allowNull: false,
      unique: true,
      set(val: string) {
        this.setDataValue("email", String(val || "").toLowerCase().trim());
      },
    },
    reason: { type: DataTypes.STRING, allowNull: true },
    source: { type: DataTypes.STRING, allowNull: true },
  },
  {
    sequelize,
    modelName: "EmailSuppression",
    tableName: "EmailSuppressions",
    indexes: [{ unique: true, fields: ["email"] }],
  }
);

export class LeadContact extends Model {
  public id!: string;
  public leadId!: string;
  public firstName!: string;
  public lastName!: string;
  public email!: string | null;
  public phone!: string | null;
  public role!: string | null;
  public message!: string | null;
  public sourceChannel!: string | null;
  public createdAt!: Date;
}

LeadContact.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: false },
    firstName: { type: DataTypes.STRING, allowNull: false },
    lastName: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    role: { type: DataTypes.STRING, allowNull: true },
    message: { type: DataTypes.TEXT, allowNull: true },
    sourceChannel: { type: DataTypes.STRING, allowNull: true },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  },
  { sequelize, modelName: "LeadContact", tableName: "LeadContacts", updatedAt: false }
);

// LeadContact Associations
Lead.hasMany(LeadContact, { foreignKey: "leadId", as: "contacts" });
LeadContact.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

// ── Approval Hierarchy Engine Models ────────────────────────
export class SalesApprovalProfile extends Model {
  public id!: string;
  public salesRepId!: string;
  public selfApprovalLimit!: number;
  public discountApprovalLimit!: number;
  public minimumMargin!: number;
  public teamLeadId!: string | null;
  public approvalEnabled!: boolean;
  public effectiveFrom!: Date | null;
  public effectiveUntil!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SalesApprovalProfile.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    salesRepId: { type: DataTypes.UUID, allowNull: false, unique: true },
    selfApprovalLimit: { type: DataTypes.DECIMAL(15, 2), defaultValue: 1000000 },
    discountApprovalLimit: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.10 },
    minimumMargin: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.20 },
    teamLeadId: { type: DataTypes.UUID, allowNull: true },
    approvalEnabled: { type: DataTypes.BOOLEAN, defaultValue: true },
    effectiveFrom: { type: DataTypes.DATE, allowNull: true },
    effectiveUntil: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "SalesApprovalProfile", tableName: "SalesApprovalProfiles" }
);

export class AdminApprovalPolicy extends Model {
  public id!: string;
  public maximumSalesRepApproval!: number;
  public maximumTeamLeadApproval!: number;
  public maximumRepDiscount!: number;
  public maximumTeamLeadDiscount!: number;
  public minimumAllowedMargin!: number;
  public updatedById!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

AdminApprovalPolicy.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    maximumSalesRepApproval: { type: DataTypes.DECIMAL(15, 2), defaultValue: 2500000 },
    maximumTeamLeadApproval: { type: DataTypes.DECIMAL(15, 2), defaultValue: 10000000 },
    maximumRepDiscount: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.10 },
    maximumTeamLeadDiscount: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.20 },
    minimumAllowedMargin: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.15 },
    updatedById: { type: DataTypes.UUID, allowNull: true },
  },
  { sequelize, modelName: "AdminApprovalPolicy", tableName: "AdminApprovalPolicies" }
);

export class ApprovalAuditLog extends Model {
  public id!: string;
  public quoteId!: string;
  public salesRepId!: string;
  public approvalLevel!: string;
  public requiredLimit!: number | null;
  public actualQuoteValue!: number;
  public discount!: number;
  public margin!: number | null;
  public approverId!: string | null;
  public decision!: string;
  public comment!: string | null;
  public previousStatus!: string | null;
  public newStatus!: string | null;
  public reason!: string;
  public createdAt!: Date;
}

ApprovalAuditLog.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    quoteId: { type: DataTypes.UUID, allowNull: false },
    salesRepId: { type: DataTypes.UUID, allowNull: false },
    approvalLevel: { type: DataTypes.STRING, allowNull: false },
    requiredLimit: { type: DataTypes.DECIMAL(15, 2), allowNull: true },
    actualQuoteValue: { type: DataTypes.DECIMAL(15, 2), allowNull: false },
    discount: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0 },
    margin: { type: DataTypes.DECIMAL(5, 4), allowNull: true },
    approverId: { type: DataTypes.UUID, allowNull: true },
    decision: { type: DataTypes.STRING, allowNull: false },
    comment: { type: DataTypes.TEXT, allowNull: true },
    previousStatus: { type: DataTypes.STRING, allowNull: true },
    newStatus: { type: DataTypes.STRING, allowNull: true },
    reason: { type: DataTypes.TEXT, allowNull: false },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
  },
  { sequelize, modelName: "ApprovalAuditLog", tableName: "ApprovalAuditLogs", updatedAt: false }
);

// ── Performance-Aware Lead Assignment Policy & Auditing ──────
export class SalesAssignmentPolicy extends Model {
  public id!: string;
  public weights!: string; // JSON
  public highValueThreshold!: number;
  public strategicLeadScoreThreshold!: number;
  public minSampleSize!: number;
  public bayesianPrior!: number;
  public bayesianWeight!: number;
  public highValueExperienceTiers!: string; // JSON
  public isPerformanceRoutingEnabled!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SalesAssignmentPolicy.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    weights: {
      type: DataTypes.TEXT,
      defaultValue: JSON.stringify({
        conversionRate: 0.20,
        industrySkill: 0.20,
        territoryMatch: 0.10,
        revenuePerformance: 0.10,
        experienceTier: 0.10,
        responseTime: 0.05,
        slaCompliance: 0.05,
        workloadCapacity: 0.10,
        fairnessDistribution: 0.05,
        managerRating: 0.05
      })
    },
    highValueThreshold: { type: DataTypes.DECIMAL(15, 2), defaultValue: 10000000 },
    strategicLeadScoreThreshold: { type: DataTypes.INTEGER, defaultValue: 85 },
    minSampleSize: { type: DataTypes.INTEGER, defaultValue: 5 },
    bayesianPrior: { type: DataTypes.DECIMAL(5, 4), defaultValue: 0.25 },
    bayesianWeight: { type: DataTypes.INTEGER, defaultValue: 3 },
    highValueExperienceTiers: {
      type: DataTypes.TEXT,
      defaultValue: JSON.stringify(["Senior Sales Representative", "Enterprise AE", "Strategic AE", "senior_ae", "sales_manager"])
    },
    isPerformanceRoutingEnabled: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "SalesAssignmentPolicy", tableName: "SalesAssignmentPolicies" }
);

export class LeadAssignmentAudit extends Model {
  public id!: string;
  public leadId!: string | null;
  public previousOwnerId!: string | null;
  public assignedToId!: string;
  public assignmentType!: string;
  public leadPriorityScore!: number;
  public expectedRevenue!: number;
  public candidateScores!: string; // JSON string
  public winningScore!: number;
  public reason!: string;
  public triggerSource!: string;
  public createdAt!: Date;
}

LeadAssignmentAudit.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    previousOwnerId: { type: DataTypes.UUID, allowNull: true },
    assignedToId: { type: DataTypes.UUID, allowNull: false },
    assignmentType: { type: DataTypes.STRING, allowNull: false },
    leadPriorityScore: { type: DataTypes.DECIMAL(5, 2), defaultValue: 50.0 },
    expectedRevenue: { type: DataTypes.DECIMAL(15, 2), defaultValue: 0 },
    candidateScores: { type: DataTypes.TEXT, allowNull: false },
    winningScore: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: false },
    triggerSource: { type: DataTypes.STRING, defaultValue: "automated" },
    createdAt: { type: DataTypes.DATE, defaultValue: DataTypes.NOW }
  },
  { sequelize, modelName: "LeadAssignmentAudit", tableName: "LeadAssignmentAudits", updatedAt: false }
);

// Approval Hierarchy Associations
User.hasOne(SalesApprovalProfile, { foreignKey: "salesRepId", as: "approvalProfile" });
SalesApprovalProfile.belongsTo(User, { foreignKey: "salesRepId", as: "salesRep" });
SalesApprovalProfile.belongsTo(User, { foreignKey: "teamLeadId", as: "teamLead" });

Quote.hasMany(ApprovalAuditLog, { foreignKey: "quoteId", as: "auditLogs" });
ApprovalAuditLog.belongsTo(Quote, { foreignKey: "quoteId", as: "quote" });
ApprovalAuditLog.belongsTo(User, { foreignKey: "salesRepId", as: "salesRep" });
ApprovalAuditLog.belongsTo(User, { foreignKey: "approverId", as: "approver" });

// LeadAssignment Audit Associations
Lead.hasMany(LeadAssignmentAudit, { foreignKey: "leadId", as: "assignmentAudits" });
LeadAssignmentAudit.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
LeadAssignmentAudit.belongsTo(User, { foreignKey: "assignedToId", as: "assignedTo" });
LeadAssignmentAudit.belongsTo(User, { foreignKey: "previousOwnerId", as: "previousOwner" });

// ─── DealOwner (commission split) ────────────────────────────────────────────
export class DealOwner extends Model {
  public id!: string;
  public dealId!: string;
  public userId!: string;
  public splitPct!: number;
  public role!: string | null; // 'qualifying_rep' | 'closing_ae' | 'support'
}

DealOwner.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dealId: { type: DataTypes.UUID, allowNull: false },
    userId: { type: DataTypes.UUID, allowNull: false },
    splitPct: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: 100.0 },
    role: { type: DataTypes.STRING, allowNull: true }
  },
  { sequelize, modelName: "DealOwner", tableName: "DealOwners" }
);

Deal.hasMany(DealOwner, { foreignKey: "dealId", as: "owners" });
DealOwner.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
DealOwner.belongsTo(User, { foreignKey: "userId", as: "user" });
User.hasMany(DealOwner, { foreignKey: "userId", as: "dealOwnerships" });

// ─── WorkspaceSetting (admin-only key-value config) ───────────────────────────
export class WorkspaceSetting extends Model {
  public id!: string;
  public key!: string;
  public value!: string;
  public description!: string | null;
  public updatedBy!: string | null;
}

WorkspaceSetting.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    key: { type: DataTypes.STRING, allowNull: false, unique: true },
    value: { type: DataTypes.TEXT, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    updatedBy: { type: DataTypes.UUID, allowNull: true }
  },
  { sequelize, modelName: "WorkspaceSetting", tableName: "WorkspaceSettings" }
);

// ─── DiscountPolicy (role-based discount authority master data) ───────────────
export class DiscountPolicy extends Model {
  public id!: string;
  public role!: string;
  public maxDiscountPercent!: number;
  public description!: string | null;
  public isActive!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

DiscountPolicy.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    role: { type: DataTypes.STRING, allowNull: false, unique: true },
    maxDiscountPercent: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    isActive: { type: DataTypes.BOOLEAN, defaultValue: true }
  },
  { sequelize, modelName: "DiscountPolicy", tableName: "DiscountPolicies" }
);

// ─── Campaign & Marketing Attribution Models ─────────────────────────────────

export class CampaignMember extends Model {
  public id!: string;
  public campaignId!: string;
  public leadId!: string;
  public status!: string;
}

CampaignMember.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    campaignId: { type: DataTypes.UUID, allowNull: false },
    leadId: { type: DataTypes.UUID, allowNull: false },
    status: { type: DataTypes.ENUM("Sent", "Responded", "Converted", "Opted Out"), defaultValue: "Sent" }
  },
  { sequelize, modelName: "CampaignMember", tableName: "CampaignMembers" }
);

export class Campaign extends Model {
  public id!: string;
  public name!: string;
  public code!: string;
  public description!: string | null;
  public channel!: string;
  public platform!: string | null;
  public status!: string;
  public startDate!: Date | null;
  public endDate!: Date | null;
  public budget!: number;
  public actualSpend!: number | null;
  public currency!: string;
  public ownerId!: string | null;
  public targetAudience!: string | null;
  public objective!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

Campaign.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    code: { type: DataTypes.STRING, allowNull: false, unique: true },
    description: { type: DataTypes.TEXT, allowNull: true },
    channel: { type: DataTypes.STRING, allowNull: false, defaultValue: "Other" },
    platform: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "DRAFT" },
    startDate: { type: DataTypes.DATE, allowNull: true },
    endDate: { type: DataTypes.DATE, allowNull: true },
    budget: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
    actualSpend: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
    currency: { type: DataTypes.STRING, defaultValue: "INR" },
    ownerId: { type: DataTypes.UUID, allowNull: true },
    targetAudience: { type: DataTypes.TEXT, allowNull: true },
    objective: { type: DataTypes.STRING, allowNull: true }
  },
  { sequelize, modelName: "Campaign", tableName: "Campaigns" }
);

export class CampaignAd extends Model {
  public id!: string;
  public campaignId!: string;
  public name!: string;
  public externalId!: string | null;
  public platform!: string | null;
  public creativeType!: string | null;
  public status!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
}

CampaignAd.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    campaignId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    externalId: { type: DataTypes.STRING, allowNull: true },
    platform: { type: DataTypes.STRING, allowNull: true },
    creativeType: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "ACTIVE" }
  },
  { sequelize, modelName: "CampaignAd", tableName: "CampaignAds" }
);

export class CampaignMessage extends Model {
  public id!: string;
  public campaignId!: string;
  public name!: string;
  public channel!: 'EMAIL' | 'WHATSAPP';
  public templateSid!: string | null;
  public templateVariables!: string | null;
  public subject!: string | null;
  public bodyHtml!: string | null;
  public audienceFilter!: string | null;
  public status!: string; // 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'PARTIAL' | 'FAILED' | 'CANCELLED'
  public scheduledAt!: Date | null;
  public sentAt!: Date | null;
  public createdBy!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

CampaignMessage.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    campaignId: { type: DataTypes.UUID, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    channel: { type: DataTypes.STRING, allowNull: false, defaultValue: "EMAIL" },
    templateSid: { type: DataTypes.STRING, allowNull: true },
    templateVariables: { type: DataTypes.TEXT, allowNull: true },
    subject: { type: DataTypes.STRING, allowNull: true },
    bodyHtml: { type: DataTypes.TEXT, allowNull: true },
    audienceFilter: { type: DataTypes.TEXT, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "DRAFT" },
    scheduledAt: { type: DataTypes.DATE, allowNull: true },
    sentAt: { type: DataTypes.DATE, allowNull: true },
    createdBy: { type: DataTypes.UUID, allowNull: true }
  },
  { sequelize, modelName: "CampaignMessage", tableName: "CampaignMessages" }
);

export class CampaignRecipient extends Model {
  public id!: string;
  public campaignMessageId!: string;
  public leadId!: string | null;
  public email!: string | null;
  public phone!: string | null;
  public providerMessageId!: string | null;
  public status!: string; // 'QUEUED' | 'SENDING' | 'SENT' | 'FAILED' | 'SKIPPED'
  public skipReason!: string | null;
  public sentAt!: Date | null;
  public deliveredAt!: Date | null;
  public readAt!: Date | null;
  public openedAt!: Date | null;
  public clickedAt!: Date | null;
  public unsubscribedAt!: Date | null;
  public error!: string | null;
  public createdAt!: Date;
}

CampaignRecipient.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    campaignMessageId: { type: DataTypes.UUID, allowNull: false },
    leadId: { type: DataTypes.UUID, allowNull: true },
    email: { type: DataTypes.STRING, allowNull: true },
    phone: { type: DataTypes.STRING, allowNull: true },
    providerMessageId: { type: DataTypes.STRING, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "QUEUED" },
    skipReason: { type: DataTypes.STRING, allowNull: true },
    sentAt: { type: DataTypes.DATE, allowNull: true },
    deliveredAt: { type: DataTypes.DATE, allowNull: true },
    readAt: { type: DataTypes.DATE, allowNull: true },
    openedAt: { type: DataTypes.DATE, allowNull: true },
    clickedAt: { type: DataTypes.DATE, allowNull: true },
    unsubscribedAt: { type: DataTypes.DATE, allowNull: true },
    error: { type: DataTypes.TEXT, allowNull: true }
  },
  { sequelize, modelName: "CampaignRecipient", tableName: "CampaignRecipients", updatedAt: false }
);


export class LeadAttribution extends Model {
  public id!: string;
  public leadId!: string;
  public channel!: string;
  public sourceType!: string;
  public sourceName!: string | null;
  public sourceEntityId!: string | null;
  public referringAccountId!: string | null;
  public campaignId!: string | null;
  public adId!: string | null;
  public landingPage!: string | null;
  public referrer!: string | null;
  public utmSource!: string | null;
  public utmMedium!: string | null;
  public utmCampaign!: string | null;
  public utmTerm!: string | null;
  public utmContent!: string | null;
  public clickId!: string | null;
  public touchType!: string;
  public firstTouchAt!: Date | null;
  public lastTouchAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

LeadAttribution.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: false },
    channel: { type: DataTypes.STRING, allowNull: false },
    sourceType: { type: DataTypes.STRING, allowNull: false },
    sourceName: { type: DataTypes.STRING, allowNull: true },
    sourceEntityId: { type: DataTypes.UUID, allowNull: true },
    referringAccountId: { type: DataTypes.UUID, allowNull: true },
    campaignId: { type: DataTypes.UUID, allowNull: true },
    adId: { type: DataTypes.UUID, allowNull: true },
    landingPage: { type: DataTypes.STRING, allowNull: true },
    referrer: { type: DataTypes.STRING, allowNull: true },
    utmSource: { type: DataTypes.STRING, allowNull: true },
    utmMedium: { type: DataTypes.STRING, allowNull: true },
    utmCampaign: { type: DataTypes.STRING, allowNull: true },
    utmTerm: { type: DataTypes.STRING, allowNull: true },
    utmContent: { type: DataTypes.STRING, allowNull: true },
    clickId: { type: DataTypes.STRING, allowNull: true },
    touchType: { type: DataTypes.STRING, defaultValue: "FIRST_TOUCH" },
    firstTouchAt: { type: DataTypes.DATE, allowNull: true },
    lastTouchAt: { type: DataTypes.DATE, allowNull: true }
  },
  { sequelize, modelName: "LeadAttribution", tableName: "LeadAttributions" }
);

export class AttributionEvent extends Model {
  public id!: string;
  public leadId!: string | null;
  public opportunityId!: string | null;
  public channel!: string;
  public sourceType!: string;
  public sourceName!: string | null;
  public campaignId!: string | null;
  public adId!: string | null;
  public timestamp!: Date;
  public metadata!: string;
  public createdAt!: Date;
}

AttributionEvent.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId: { type: DataTypes.UUID, allowNull: true },
    opportunityId: { type: DataTypes.UUID, allowNull: true },
    channel: { type: DataTypes.STRING, allowNull: false },
    sourceType: { type: DataTypes.STRING, allowNull: false },
    sourceName: { type: DataTypes.STRING, allowNull: true },
    campaignId: { type: DataTypes.UUID, allowNull: true },
    adId: { type: DataTypes.UUID, allowNull: true },
    timestamp: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
    metadata: { type: DataTypes.TEXT, defaultValue: "{}" }
  },
  { sequelize, modelName: "AttributionEvent", tableName: "AttributionEvents", updatedAt: false }
);

export class FlaggedLead extends Model {
  public id!: string;
  public payload!: any;
  public source!: string;
  public ip!: string | null;
  public reason!: string;
  public reviewed!: boolean;
  public channel!: string | null;
  public disposition!: string | null; // review | pending_clarification | archived | promoted | rejected
  public intentLabel!: string | null;
  public intentScore!: number | null;
  public explanation!: string | null;
  public senderEmail!: string | null;
  public subject!: string | null;
  public promotedLeadId!: string | null;
  public reviewedById!: string | null;
  public reviewedAt!: Date | null;
  public autoReplySentAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

FlaggedLead.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    payload: { type: DataTypes.JSON, allowNull: false },
    source: { type: DataTypes.STRING, allowNull: false, defaultValue: "Website" },
    ip: { type: DataTypes.STRING, allowNull: true },
    reason: { type: DataTypes.STRING, allowNull: false },
    reviewed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    channel: { type: DataTypes.STRING, allowNull: true, defaultValue: "email" },
    disposition: { type: DataTypes.STRING, allowNull: true, defaultValue: "review" },
    intentLabel: { type: DataTypes.STRING, allowNull: true },
    intentScore: { type: DataTypes.INTEGER, allowNull: true },
    explanation: { type: DataTypes.TEXT, allowNull: true },
    senderEmail: { type: DataTypes.STRING, allowNull: true },
    subject: { type: DataTypes.STRING, allowNull: true },
    promotedLeadId: { type: DataTypes.UUID, allowNull: true },
    reviewedById: { type: DataTypes.UUID, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    autoReplySentAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "FlaggedLead", tableName: "FlaggedLeads" }
);

// ─────────────────────────────────────────────────────────────────────────────
// EnrichmentUsage — Hunter.io credit tracking
// ─────────────────────────────────────────────────────────────────────────────
export class EnrichmentUsage extends Model {
  public id!: string;
  public leadId!: string | null;
  public provider!: string;
  public domain!: string | null;
  public status!: string; // enriched | skipped | failed | rate_limited
  public httpStatus!: number | null;
  public errorMessage!: string | null;
  public calledAt!: Date;
}

EnrichmentUsage.init(
  {
    id:           { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId:       { type: DataTypes.UUID, allowNull: true },
    provider:     { type: DataTypes.STRING(50),  allowNull: false, defaultValue: "hunter" },
    domain:       { type: DataTypes.STRING(255), allowNull: true },
    status:       { type: DataTypes.STRING(20),  allowNull: false },
    httpStatus:   { type: DataTypes.INTEGER,     allowNull: true },
    errorMessage: { type: DataTypes.TEXT,        allowNull: true },
    calledAt:     { type: DataTypes.DATE,        allowNull: false, defaultValue: DataTypes.NOW }
  },
  { sequelize, modelName: "EnrichmentUsage", tableName: "EnrichmentUsages" }
);

// ─────────────────────────────────────────────────────────────────────────────
// LeadContactDiscovery — Hunter.io on-demand domain contact discovery
// ─────────────────────────────────────────────────────────────────────────────
export class LeadContactDiscovery extends Model {
  public id!: string;
  public leadId!: string;
  public domain!: string;
  public contactsFound!: string; // JSON string of normalized DiscoveredContact[]
  public emailPattern!: string | null;
  public totalFound!: number;
  public discoveredAt!: Date;
  public requestedById!: string | null;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

LeadContactDiscovery.init(
  {
    id:            { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    leadId:        { type: DataTypes.UUID, allowNull: false },
    domain:        { type: DataTypes.STRING(255), allowNull: false },
    contactsFound: { type: DataTypes.TEXT, allowNull: false, defaultValue: "[]" },
    emailPattern:  { type: DataTypes.STRING(100), allowNull: true },
    totalFound:    { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    discoveredAt:  { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    requestedById: { type: DataTypes.UUID, allowNull: true }
  },
  { sequelize, modelName: "LeadContactDiscovery", tableName: "LeadContactDiscoveries" }
);

Lead.hasMany(LeadContactDiscovery, { foreignKey: "leadId", as: "contactDiscoveries" });
LeadContactDiscovery.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

User.hasMany(LeadContactDiscovery, { foreignKey: "requestedById", as: "requestedDiscoveries" });
LeadContactDiscovery.belongsTo(User, { foreignKey: "requestedById", as: "requestedBy" });

export class IntentDecision extends Model {
  public id!: string;
  public channel!: string;
  public senderEmail!: string;
  public subject!: string | null;
  public label!: string;
  public leadScore!: number;
  public confidence!: string;
  public action!: string;
  public reason!: string | null;
  public language!: string | null;
  public wouldHaveBlocked!: boolean;
  public enforced!: boolean;
  public leadId!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

IntentDecision.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    channel: { type: DataTypes.STRING, allowNull: false, defaultValue: "email" },
    senderEmail: { type: DataTypes.STRING, allowNull: false },
    subject: { type: DataTypes.STRING, allowNull: true },
    label: { type: DataTypes.STRING, allowNull: false },
    leadScore: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 50 },
    confidence: { type: DataTypes.STRING, allowNull: false, defaultValue: "medium" },
    action: { type: DataTypes.STRING, allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: true },
    language: { type: DataTypes.STRING, allowNull: true, defaultValue: "en" },
    wouldHaveBlocked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    enforced: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    leadId: { type: DataTypes.UUID, allowNull: true },
  },
  { sequelize, modelName: "IntentDecision", tableName: "IntentDecisions" }
);

export class SenderRule extends Model {
  public id!: string;
  public type!: "allow" | "block";
  public matchType!: "email" | "domain";
  public value!: string;
  public createdById!: string | null;
  public note!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SenderRule.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    type: { type: DataTypes.STRING, allowNull: false },
    matchType: { type: DataTypes.STRING, allowNull: false },
    value: { type: DataTypes.STRING, allowNull: false },
    createdById: { type: DataTypes.UUID, allowNull: true },
    note: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, modelName: "SenderRule", tableName: "SenderRules" }
);

FlaggedLead.belongsTo(User, { foreignKey: "reviewedById", as: "reviewedBy" });
FlaggedLead.belongsTo(Lead, { foreignKey: "promotedLeadId", as: "promotedLead" });
IntentDecision.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
SenderRule.belongsTo(User, { foreignKey: "createdById", as: "createdBy" });

// ─── Campaign & Attribution Associations ─────────────────────────────────────
User.hasMany(Campaign, { foreignKey: "ownerId", as: "campaigns" });
Campaign.belongsTo(User, { foreignKey: "ownerId", as: "owner" });

Campaign.hasMany(CampaignAd, { foreignKey: "campaignId", as: "ads" });
CampaignAd.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaign" });

Campaign.hasMany(Lead, { foreignKey: "campaignId", as: "leads" });
Lead.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaignModel" });

Campaign.hasMany(Deal, { foreignKey: "campaignId", as: "deals" });
Deal.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaignModel" });

CampaignAd.hasMany(Lead, { foreignKey: "adId", as: "leads" });
Lead.belongsTo(CampaignAd, { foreignKey: "adId", as: "ad" });

CampaignAd.hasMany(Deal, { foreignKey: "adId", as: "deals" });
Deal.belongsTo(CampaignAd, { foreignKey: "adId", as: "ad" });

Lead.belongsTo(Account, { foreignKey: "referringAccountId", as: "referringAccount" });
Account.hasMany(Lead, { foreignKey: "referringAccountId", as: "referredLeads" });

Lead.hasMany(LeadAttribution, { foreignKey: "leadId", as: "attributions" });
LeadAttribution.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
LeadAttribution.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaign" });
LeadAttribution.belongsTo(CampaignAd, { foreignKey: "adId", as: "ad" });
LeadAttribution.belongsTo(Account, { foreignKey: "referringAccountId", as: "referringAccount" });

Lead.hasMany(AttributionEvent, { foreignKey: "leadId", as: "attributionEvents" });
AttributionEvent.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Deal.hasMany(AttributionEvent, { foreignKey: "opportunityId", as: "attributionEvents" });
AttributionEvent.belongsTo(Deal, { foreignKey: "opportunityId", as: "opportunity" });
AttributionEvent.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaign" });
AttributionEvent.belongsTo(CampaignAd, { foreignKey: "adId", as: "ad" });

// ─── Supply & Fulfillment Associations ───────────────────────────────────────
PurchaseOrder.hasOne(Fulfillment, { foreignKey: "orderId", as: "fulfillment" });
Fulfillment.belongsTo(PurchaseOrder, { foreignKey: "orderId", as: "order" });

User.hasMany(Fulfillment, { foreignKey: "assignedUserId", as: "fulfillments" });
Fulfillment.belongsTo(User, { foreignKey: "assignedUserId", as: "assignedUser" });

User.hasMany(PurchaseOrder, { foreignKey: "salesOwnerId", as: "salesOrders" });
PurchaseOrder.belongsTo(User, { foreignKey: "salesOwnerId", as: "salesOwner" });

Fulfillment.hasMany(FulfillmentItem, { foreignKey: "fulfillmentId", as: "items" });
FulfillmentItem.belongsTo(Fulfillment, { foreignKey: "fulfillmentId", as: "fulfillment" });

PriceBookEntry.hasMany(FulfillmentItem, { foreignKey: "productServiceId", as: "fulfillmentItems" });
FulfillmentItem.belongsTo(PriceBookEntry, { foreignKey: "productServiceId", as: "product" });

QuoteLineItem.hasMany(FulfillmentItem, { foreignKey: "quoteLineItemId", as: "fulfillmentItems" });
FulfillmentItem.belongsTo(QuoteLineItem, { foreignKey: "quoteLineItemId", as: "quoteLineItem" });

Account.hasMany(Account, { as: "subsidiaries", foreignKey: "parentAccountId" });
Account.belongsTo(Account, { as: "parentAccount", foreignKey: "parentAccountId" });

Account.hasMany(Subscription, { foreignKey: "accountId", as: "subscriptions" });
Subscription.belongsTo(Account, { foreignKey: "accountId", as: "account" });

Campaign.hasMany(CampaignMember, { foreignKey: "campaignId", as: "members" });
CampaignMember.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaign" });

Lead.hasMany(CampaignMember, { foreignKey: "leadId", as: "campaignMembers" });
CampaignMember.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });

Campaign.hasMany(CampaignMessage, { foreignKey: "campaignId", as: "messages" });
CampaignMessage.belongsTo(Campaign, { foreignKey: "campaignId", as: "campaign" });

CampaignMessage.hasMany(CampaignRecipient, { foreignKey: "campaignMessageId", as: "recipients" });
CampaignRecipient.belongsTo(CampaignMessage, { foreignKey: "campaignMessageId", as: "message" });

CampaignRecipient.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Lead.hasMany(CampaignRecipient, { foreignKey: "leadId", as: "campaignRecipients" });

CampaignMessage.belongsTo(User, { foreignKey: "createdBy", as: "author" });
User.hasMany(CampaignMessage, { foreignKey: "createdBy", as: "createdCampaignMessages" });

// ─── Site Inspection Models ───────────────────────────────────────────────────

export class SiteBase extends Model {
  public id!: string;
  public code!: string;
  public name!: string;
  public region!: string;
  public latitude!: number;
  public longitude!: number;
  public isActive!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SiteBase.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    code: { type: DataTypes.STRING, allowNull: false, unique: true },
    name: { type: DataTypes.STRING, allowNull: false },
    region: { type: DataTypes.STRING, allowNull: false },
    latitude: { type: DataTypes.FLOAT, allowNull: false },
    longitude: { type: DataTypes.FLOAT, allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, modelName: "SiteBase", tableName: "SiteBases" }
);

export class SiteFacility extends Model {
  public id!: string;
  public serviceType!: string;
  public name!: string;
  public area!: string | null;
  public region!: string | null;
  public nearestSiteLocationId!: string | null;
  public mapLinkOrCoordinates!: string | null;
  public notes!: string | null;
  public lat!: number;
  public lng!: number;
  public sortOrder!: number;
  public isActive!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SiteFacility.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    serviceType: { type: DataTypes.STRING, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    area: { type: DataTypes.STRING, allowNull: true },
    region: { type: DataTypes.STRING, allowNull: true },
    nearestSiteLocationId: { type: DataTypes.UUID, allowNull: true },
    mapLinkOrCoordinates: { type: DataTypes.TEXT, allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    lat: { type: DataTypes.FLOAT, allowNull: false },
    lng: { type: DataTypes.FLOAT, allowNull: false },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, modelName: "SiteFacility", tableName: "SiteFacilities" }
);

export type SiteInspectionStatus = "REQUESTED" | "DRAFT" | "SUBMITTED" | "CHANGES_REQUESTED" | "APPROVED" | "CANCELLED";

export class SiteInspection extends Model {
  public id!: string;
  public inspectionNumber!: string;
  public leadId!: string;
  public dealId!: string | null;
  public status!: SiteInspectionStatus;
  public assignedToId!: string | null;
  public requestedById!: string | null;
  public requestNote!: string | null;
  public dueAt!: Date | null;
  public baseId!: string | null;
  public baseName!: string | null;
  public siteName!: string | null;
  public siteAddress!: string | null;
  public latitude!: number | null;
  public longitude!: number | null;
  public auditAt!: Date | null;
  public rfqNumber!: string | null;
  public scopeSummary!: string | null;
  public clientOrganization!: string | null;
  public clientRepName!: string | null;
  public clientRepPhone!: string | null;
  public mobilizationRoute!: string | null;
  public mobilizationKm!: number | null;
  public speedLimitKmh!: number;
  public baseToSiteStraightKm!: number | null;
  public totalCycleKm!: number | null;
  public estFuelLitres!: number | null;
  public observations!: string | null;
  public accepted!: boolean;
  public submittedAt!: Date | null;
  public reviewedById!: string | null;
  public reviewedAt!: Date | null;
  public reviewComment!: string | null;
  public revision!: number;
  // Phase 2 (all nullable / additive)
  public siteAreaName!: string | null;
  public siteLatitudeHint!: number | null;
  public siteLongitudeHint!: number | null;
  public siteLocationSource!: string | null;
  public priority!: "URGENT" | "NORMAL" | "LOW" | null;
  public priorityReason!: string | null;
  public requiredCertifications!: string | null;
  public assignmentMode!: string | null;
  public assignmentState!: string | null;
  public assignmentReason!: string | null;
  public assignedAt!: Date | null;
  public requestedInspectorId!: string | null;
  public requestedInspectorReason!: string | null;
  public acceptedAt!: Date | null;
  public declinedAt!: Date | null;
  public declineReason!: string | null;
  public scheduledVisitAt!: Date | null;
  public startedAt!: Date | null;
  public slaAcceptDueAt!: Date | null;
  public slaScheduleDueAt!: Date | null;
  public slaSubmitDueAt!: Date | null;
  public slaReviewDueAt!: Date | null;
  public waitingOnClientReason!: string | null;
  public waitingOnClientExpectedAt!: Date | null;
  public slaPausedAt!: Date | null;
  public slaTotalPausedMinutes!: number;
  public moreTimeReason!: string | null;
  public moreTimeRequestedHours!: number | null;
  public moreTimeStatus!: string | null;
  public moreTimeApprovedById!: string | null;
  public moreTimeApprovedAt!: Date | null;
  public escalatedToOpsAt!: Date | null;
  public escalatedToDirectorAt!: Date | null;
  public hseChecklist!: Record<string, boolean> | null;
  public hseRiskLevel!: string | null;
  public hseNotes!: string | null;
  public hseReviewedById!: string | null;
  public hseReviewedAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;

  public lead?: any;
  public deal?: any;
  public base?: any;
  public assignedTo?: any;
  public requestedBy?: any;
  public reviewedBy?: any;
  public services?: any[];
  public attachments?: any[];
}

SiteInspection.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    inspectionNumber: { type: DataTypes.STRING, allowNull: false, unique: true },
    leadId: { type: DataTypes.UUID, allowNull: false },
    dealId: { type: DataTypes.UUID, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "REQUESTED" },
    assignedToId: { type: DataTypes.UUID, allowNull: true },
    requestedById: { type: DataTypes.UUID, allowNull: true },
    requestNote: { type: DataTypes.TEXT, allowNull: true },
    dueAt: { type: DataTypes.DATE, allowNull: true },
    baseId: { type: DataTypes.UUID, allowNull: true },
    baseName: { type: DataTypes.STRING, allowNull: true },
    siteName: { type: DataTypes.STRING, allowNull: true },
    siteAddress: { type: DataTypes.TEXT, allowNull: true },
    latitude: { type: DataTypes.FLOAT, allowNull: true },
    longitude: { type: DataTypes.FLOAT, allowNull: true },
    auditAt: { type: DataTypes.DATE, allowNull: true },
    rfqNumber: { type: DataTypes.STRING, allowNull: true },
    scopeSummary: { type: DataTypes.TEXT, allowNull: true },
    clientOrganization: { type: DataTypes.STRING, allowNull: true },
    clientRepName: { type: DataTypes.STRING, allowNull: true },
    clientRepPhone: { type: DataTypes.STRING, allowNull: true },
    mobilizationRoute: { type: DataTypes.TEXT, allowNull: true },
    mobilizationKm: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    speedLimitKmh: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 80 },
    baseToSiteStraightKm: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    totalCycleKm: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    estFuelLitres: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    observations: { type: DataTypes.TEXT, allowNull: true },
    accepted: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    submittedAt: { type: DataTypes.DATE, allowNull: true },
    reviewedById: { type: DataTypes.UUID, allowNull: true },
    reviewedAt: { type: DataTypes.DATE, allowNull: true },
    reviewComment: { type: DataTypes.TEXT, allowNull: true },
    revision: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
    // Phase 2 columns — added by 20261030100000-site-inspection-phase2-assignment.js
    siteAreaName: { type: DataTypes.STRING, allowNull: true },
    siteLatitudeHint: { type: DataTypes.FLOAT, allowNull: true },
    siteLongitudeHint: { type: DataTypes.FLOAT, allowNull: true },
    siteLocationSource: { type: DataTypes.STRING, allowNull: true },
    priority: { type: DataTypes.STRING, allowNull: true },
    priorityReason: { type: DataTypes.TEXT, allowNull: true },
    requiredCertifications: { type: DataTypes.TEXT, allowNull: true },
    assignmentMode: { type: DataTypes.STRING, allowNull: true },
    assignmentState: { type: DataTypes.STRING, allowNull: true },
    assignmentReason: { type: DataTypes.TEXT, allowNull: true },
    assignedAt: { type: DataTypes.DATE, allowNull: true },
    requestedInspectorId: { type: DataTypes.UUID, allowNull: true },
    requestedInspectorReason: { type: DataTypes.TEXT, allowNull: true },
    acceptedAt: { type: DataTypes.DATE, allowNull: true },
    declinedAt: { type: DataTypes.DATE, allowNull: true },
    declineReason: { type: DataTypes.TEXT, allowNull: true },
    scheduledVisitAt: { type: DataTypes.DATE, allowNull: true },
    startedAt: { type: DataTypes.DATE, allowNull: true },
    slaAcceptDueAt: { type: DataTypes.DATE, allowNull: true },
    slaScheduleDueAt: { type: DataTypes.DATE, allowNull: true },
    slaSubmitDueAt: { type: DataTypes.DATE, allowNull: true },
    slaReviewDueAt: { type: DataTypes.DATE, allowNull: true },
    // Phase 2 Stage B columns — added by 20261030110000-site-inspection-stage-b-timelines-alerts.js
    waitingOnClientReason: { type: DataTypes.TEXT, allowNull: true },
    waitingOnClientExpectedAt: { type: DataTypes.DATE, allowNull: true },
    slaPausedAt: { type: DataTypes.DATE, allowNull: true },
    slaTotalPausedMinutes: { type: DataTypes.INTEGER, allowNull: true, defaultValue: 0 },
    moreTimeReason: { type: DataTypes.TEXT, allowNull: true },
    moreTimeRequestedHours: { type: DataTypes.INTEGER, allowNull: true },
    moreTimeStatus: { type: DataTypes.STRING, allowNull: true },
    moreTimeApprovedById: { type: DataTypes.UUID, allowNull: true },
    moreTimeApprovedAt: { type: DataTypes.DATE, allowNull: true },
    escalatedToOpsAt: { type: DataTypes.DATE, allowNull: true },
    escalatedToDirectorAt: { type: DataTypes.DATE, allowNull: true },
    hseChecklist: { type: DataTypes.JSON, allowNull: true, defaultValue: {} },
    hseRiskLevel: { type: DataTypes.STRING, allowNull: true },
    hseNotes: { type: DataTypes.TEXT, allowNull: true },
    hseReviewedById: { type: DataTypes.UUID, allowNull: true },
    hseReviewedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "SiteInspection", tableName: "SiteInspections" }
);

export const PHASE2_COLUMNS = [
  "siteAreaName",
  "siteLatitudeHint",
  "siteLongitudeHint",
  "siteLocationSource",
  "priority",
  "priorityReason",
  "requiredCertifications",
  "assignmentMode",
  "assignmentState",
  "assignmentReason",
  "assignedAt",
  "requestedInspectorId",
  "requestedInspectorReason",
  "acceptedAt",
  "declinedAt",
  "declineReason",
  "scheduledVisitAt",
  "startedAt",
  "slaAcceptDueAt",
  "slaScheduleDueAt",
  "slaSubmitDueAt",
  "slaReviewDueAt",
  "waitingOnClientReason",
  "waitingOnClientExpectedAt",
  "slaPausedAt",
  "slaTotalPausedMinutes",
  "moreTimeReason",
  "moreTimeRequestedHours",
  "moreTimeStatus",
  "moreTimeApprovedById",
  "moreTimeApprovedAt",
  "escalatedToOpsAt",
  "escalatedToDirectorAt",
];

export let isPhase2SchemaReady = true;

/**
 * Checks if Phase 2 migration (20261030100000) has run in the active database.
 * If not, removes Phase 2 attributes from SiteInspection.rawAttributes so queries
 * succeed against pre-Phase 2 database tables without column errors.
 */
export async function verifyAndAdaptPhase2Schema(): Promise<boolean> {
  try {
    const dialect = sequelize.getDialect();
    let hasCol = false;
    let tableExists = true;

    if (dialect === "postgres") {
      const [tRows]: any = await sequelize.query(`
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'SiteInspections'
        LIMIT 1;
      `);
      if (!tRows || tRows.length === 0) {
        tableExists = false;
      } else {
        const [rows]: any = await sequelize.query(`
          SELECT column_name FROM information_schema.columns 
          WHERE table_name = 'SiteInspections' AND column_name = 'siteAreaName'
          LIMIT 1;
        `);
        hasCol = Boolean(rows && rows.length > 0);
      }
    } else if (dialect === "sqlite") {
      const [tRows]: any = await sequelize.query(`SELECT name FROM sqlite_master WHERE type='table' AND name='SiteInspections';`);
      if (!tRows || tRows.length === 0) {
        tableExists = false;
      } else {
        const [rows]: any = await sequelize.query(`PRAGMA table_info("SiteInspections");`);
        hasCol = Boolean(rows && rows.some((r: any) => r.name === "siteAreaName"));
      }
    } else {
      hasCol = true;
    }

    if (!tableExists) {
      isPhase2SchemaReady = true;
      return true;
    }

    if (!hasCol) {
      isPhase2SchemaReady = false;
      for (const col of PHASE2_COLUMNS) {
        if ((SiteInspection as any).rawAttributes[col]) {
          delete (SiteInspection as any).rawAttributes[col];
        }
      }
      if (typeof (SiteInspection as any).refreshAttributes === "function") {
        (SiteInspection as any).refreshAttributes();
      }
      console.log("[Phase2] Migration 20261030100000 not yet applied in database. Model successfully adapted to pre-Phase 2 schema for backward compatibility.");
    } else {
      isPhase2SchemaReady = true;
    }
  } catch (err: any) {
    isPhase2SchemaReady = false;
  }
  return isPhase2SchemaReady;
}

export class SiteInspectionService extends Model {
  public id!: string;
  public inspectionId!: string;
  public serviceType!: string;
  public isActive!: boolean;
  public facilityId!: string | null;
  public facilityName!: string | null;
  public distanceKm!: number | null;
  public roadCondition!: string | null;
  public logisticsNote!: string | null;
  public wasteDescription!: string | null;
  public estimatedVolume!: number | null;
  public volumeUnit!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;

  public facility?: any;
}

SiteInspectionService.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    inspectionId: { type: DataTypes.UUID, allowNull: false },
    serviceType: { type: DataTypes.STRING, allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    facilityId: { type: DataTypes.UUID, allowNull: true },
    facilityName: { type: DataTypes.STRING, allowNull: true },
    distanceKm: { type: DataTypes.FLOAT, allowNull: true, defaultValue: 0 },
    roadCondition: { type: DataTypes.STRING, allowNull: true },
    logisticsNote: { type: DataTypes.TEXT, allowNull: true },
    wasteDescription: { type: DataTypes.TEXT, allowNull: true },
    estimatedVolume: { type: DataTypes.FLOAT, allowNull: true },
    volumeUnit: { type: DataTypes.STRING, allowNull: true },
  },
  { sequelize, modelName: "SiteInspectionService", tableName: "SiteInspectionServices" }
);

export class SiteInspectionAttachment extends Model {
  public id!: string;
  public inspectionId!: string;
  public fileName!: string;
  public mimeType!: string;
  public sizeBytes!: number;
  public storagePath!: string;
  public caption!: string | null;
  public tag!: string | null;
  public latitude!: number | null;
  public longitude!: number | null;
  public takenAt!: Date | null;
  public uploadedById!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;

  public uploadedBy?: any;
}

SiteInspectionAttachment.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    inspectionId: { type: DataTypes.UUID, allowNull: false },
    fileName: { type: DataTypes.STRING, allowNull: false },
    mimeType: { type: DataTypes.STRING, allowNull: false },
    sizeBytes: { type: DataTypes.BIGINT, allowNull: false },
    storagePath: { type: DataTypes.STRING, allowNull: false },
    caption: { type: DataTypes.STRING, allowNull: true },
    tag: { type: DataTypes.STRING, allowNull: true },
    latitude: { type: DataTypes.FLOAT, allowNull: true },
    longitude: { type: DataTypes.FLOAT, allowNull: true },
    takenAt: { type: DataTypes.DATE, allowNull: true },
    uploadedById: { type: DataTypes.UUID, allowNull: true },
  },
  { sequelize, modelName: "SiteInspectionAttachment", tableName: "SiteInspectionAttachments" }
);

// ─── Site Inspection Associations ───────────────────────────────────────────
SiteInspection.belongsTo(Lead, { foreignKey: "leadId", as: "lead" });
Lead.hasMany(SiteInspection, { foreignKey: "leadId", as: "siteInspections" });
Lead.belongsTo(SiteInspection, { foreignKey: "siteInspectionId", as: "currentSiteInspection" });

SiteInspection.belongsTo(Deal, { foreignKey: "dealId", as: "deal" });
Deal.hasMany(SiteInspection, { foreignKey: "dealId", as: "siteInspections" });

SiteInspection.belongsTo(SiteBase, { foreignKey: "baseId", as: "base" });
SiteBase.hasMany(SiteInspection, { foreignKey: "baseId", as: "inspections" });

SiteInspection.belongsTo(User, { foreignKey: "assignedToId", as: "assignedTo" });
User.hasMany(SiteInspection, { foreignKey: "assignedToId", as: "assignedSiteInspections" });

SiteInspection.belongsTo(User, { foreignKey: "requestedById", as: "requestedBy" });
SiteInspection.belongsTo(User, { foreignKey: "reviewedById", as: "reviewedBy" });

SiteInspection.hasMany(SiteInspectionService, { foreignKey: "inspectionId", as: "services" });
SiteInspectionService.belongsTo(SiteInspection, { foreignKey: "inspectionId", as: "inspection" });

SiteInspectionService.belongsTo(SiteFacility, { foreignKey: "facilityId", as: "facility" });
SiteFacility.hasMany(SiteInspectionService, { foreignKey: "facilityId", as: "inspectionServices" });

SiteInspection.hasMany(SiteInspectionAttachment, { foreignKey: "inspectionId", as: "attachments" });
SiteInspectionAttachment.belongsTo(SiteInspection, { foreignKey: "inspectionId", as: "inspection" });

SiteInspectionAttachment.belongsTo(User, { foreignKey: "uploadedById", as: "uploadedBy" });

// ─── Site Inspection Phase 2 Models ─────────────────────────────────────────

export class SiteInspectorProfile extends Model {
  public id!: string;
  public userId!: string;
  public homeBaseId!: string | null;
  public coverageBaseIds!: string | null; // JSON array
  public isAvailable!: boolean;
  public onLeaveFrom!: Date | null;
  public onLeaveTo!: Date | null;
  public maxOpenInspections!: number | null;
  public maxVisitsPerDay!: number | null;
  public maxDistanceKm!: number | null;
  public certifications!: string | null; // JSON array
  public languages!: string | null; // JSON array
  public lastAssignedAt!: Date | null;
  public createdAt!: Date;
  public updatedAt!: Date;

  public user?: any;
  public homeBase?: any;
}

SiteInspectorProfile.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false, unique: true },
    homeBaseId: { type: DataTypes.UUID, allowNull: true },
    coverageBaseIds: { type: DataTypes.TEXT, allowNull: true },
    isAvailable: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    onLeaveFrom: { type: DataTypes.DATE, allowNull: true },
    onLeaveTo: { type: DataTypes.DATE, allowNull: true },
    maxOpenInspections: { type: DataTypes.INTEGER, allowNull: true },
    maxVisitsPerDay: { type: DataTypes.INTEGER, allowNull: true },
    maxDistanceKm: { type: DataTypes.FLOAT, allowNull: true },
    certifications: { type: DataTypes.TEXT, allowNull: true },
    languages: { type: DataTypes.TEXT, allowNull: true },
    lastAssignedAt: { type: DataTypes.DATE, allowNull: true },
  },
  { sequelize, modelName: "SiteInspectorProfile", tableName: "SiteInspectorProfiles" }
);

export class SiteInspectionSetting extends Model {
  public key!: string;
  public value!: string | null; // JSON-encoded
  public updatedBy!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SiteInspectionSetting.init(
  {
    key: { type: DataTypes.STRING, primaryKey: true, allowNull: false },
    value: { type: DataTypes.TEXT, allowNull: true },
    updatedBy: { type: DataTypes.UUID, allowNull: true },
  },
  { sequelize, modelName: "SiteInspectionSetting", tableName: "SiteInspectionSettings" }
);

export class SiteHoliday extends Model {
  public id!: string;
  public date!: string; // YYYY-MM-DD (Asia/Riyadh calendar date)
  public name!: string;
  public isActive!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SiteHoliday.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    date: { type: DataTypes.DATEONLY, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { sequelize, modelName: "SiteHoliday", tableName: "SiteHolidays" }
);

export class SiteInspectionAuditLog extends Model {
  public id!: string;
  public inspectionId!: string | null;
  public entityType!: string;
  public entityId!: string | null;
  public action!: string;
  public actorId!: string | null;
  public actorRole!: string | null;
  public fromValue!: string | null;
  public toValue!: string | null;
  public reason!: string | null;
  public ip!: string | null;
  public createdAt!: Date;
}

SiteInspectionAuditLog.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    inspectionId: { type: DataTypes.UUID, allowNull: true },
    entityType: { type: DataTypes.STRING, allowNull: false },
    entityId: { type: DataTypes.STRING, allowNull: true },
    action: { type: DataTypes.STRING, allowNull: false },
    actorId: { type: DataTypes.UUID, allowNull: true },
    actorRole: { type: DataTypes.STRING, allowNull: true },
    fromValue: { type: DataTypes.TEXT, allowNull: true },
    toValue: { type: DataTypes.TEXT, allowNull: true },
    reason: { type: DataTypes.TEXT, allowNull: true },
    ip: { type: DataTypes.STRING, allowNull: true },
  },
  {
    sequelize,
    modelName: "SiteInspectionAuditLog",
    tableName: "SiteInspectionAuditLogs",
    updatedAt: false,
    hooks: {
      // Append-only: the application never edits or deletes audit entries.
      beforeUpdate: () => {
        throw new Error("SiteInspectionAuditLog is append-only and cannot be updated");
      },
      beforeBulkUpdate: () => {
        throw new Error("SiteInspectionAuditLog is append-only and cannot be updated");
      },
      beforeDestroy: () => {
        throw new Error("SiteInspectionAuditLog is append-only and cannot be deleted");
      },
      beforeBulkDestroy: () => {
        throw new Error("SiteInspectionAuditLog is append-only and cannot be deleted");
      },
    },
  }
);

SiteInspectorProfile.belongsTo(User, { foreignKey: "userId", as: "user" });
User.hasOne(SiteInspectorProfile, { foreignKey: "userId", as: "inspectorProfile" });
SiteInspectorProfile.belongsTo(SiteBase, { foreignKey: "homeBaseId", as: "homeBase" });
SiteInspectionAuditLog.belongsTo(User, { foreignKey: "actorId", as: "actor", constraints: false });
SiteInspectionAuditLog.belongsTo(SiteInspection, { foreignKey: "inspectionId", as: "inspection", constraints: false });
SiteInspection.belongsTo(User, { foreignKey: "requestedInspectorId", as: "requestedInspector", constraints: false });

export class SiteInspectionAlert extends Model {
  public id!: string;
  public dedupeKey!: string;
  public inspectionId!: string | null;
  public alertType!: string;
  public recipientId!: string;
  public recipientRole!: string | null;
  public channel!: string;
  public status!: string;
  public sentAt!: Date;
  public scheduledFor!: Date | null;
  public payload!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;

  public inspection?: any;
  public recipient?: any;
}

SiteInspectionAlert.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    dedupeKey: { type: DataTypes.STRING, allowNull: false, unique: true },
    inspectionId: { type: DataTypes.UUID, allowNull: true },
    alertType: { type: DataTypes.STRING, allowNull: false },
    recipientId: { type: DataTypes.UUID, allowNull: false },
    recipientRole: { type: DataTypes.STRING, allowNull: true },
    channel: { type: DataTypes.STRING, allowNull: false, defaultValue: "IN_APP" },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "SENT" },
    sentAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW },
    scheduledFor: { type: DataTypes.DATE, allowNull: true },
    payload: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    sequelize,
    modelName: "SiteInspectionAlert",
    tableName: "SiteInspectionAlerts",
  }
);

export class SiteInspectionAutomationRun extends Model {
  public id!: string;
  public startedAt!: Date;
  public completedAt!: Date | null;
  public alertsScanned!: number;
  public alertsTriggered!: number;
  public escalationsTriggered!: number;
  public status!: string;
  public errorDetails!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SiteInspectionAutomationRun.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    startedAt: { type: DataTypes.DATE, allowNull: false },
    completedAt: { type: DataTypes.DATE, allowNull: true },
    alertsScanned: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    alertsTriggered: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    escalationsTriggered: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "SUCCESS" },
    errorDetails: { type: DataTypes.TEXT, allowNull: true },
  },
  {
    sequelize,
    modelName: "SiteInspectionAutomationRun",
    tableName: "SiteInspectionAutomationRuns",
  }
);

SiteInspectionAlert.belongsTo(SiteInspection, { foreignKey: "inspectionId", as: "inspection", constraints: false });
SiteInspectionAlert.belongsTo(User, { foreignKey: "recipientId", as: "recipient", constraints: false });
SiteInspection.hasMany(SiteInspectionAlert, { foreignKey: "inspectionId", as: "alerts", constraints: false });

export class UserAttendance extends Model {
  public id!: string;
  public userId!: string;
  public date!: string;
  public checkInTime!: Date;
  public checkOutTime!: Date | null;
  public durationMinutes!: number | null;
  public currentBreakStart!: Date | null;
  public totalBreakMinutes!: number;
  public netDurationMinutes!: number | null;
  public status!: "Present" | "On Break" | "Late" | "Half Day" | "Left Early" | string;
  public notes!: string | null;
  public ipAddress!: string | null;
  public userAgent!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

UserAttendance.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    userId: { type: DataTypes.UUID, allowNull: false },
    date: { type: DataTypes.STRING, allowNull: false },
    checkInTime: { type: DataTypes.DATE, allowNull: false },
    checkOutTime: { type: DataTypes.DATE, allowNull: true },
    durationMinutes: { type: DataTypes.INTEGER, allowNull: true },
    currentBreakStart: { type: DataTypes.DATE, allowNull: true },
    totalBreakMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    netDurationMinutes: { type: DataTypes.INTEGER, allowNull: true },
    status: { type: DataTypes.STRING, allowNull: false, defaultValue: "Present" },
    notes: { type: DataTypes.TEXT, allowNull: true },
    ipAddress: { type: DataTypes.STRING, allowNull: true },
    userAgent: { type: DataTypes.STRING, allowNull: true },
  },
  {
    sequelize,
    modelName: "UserAttendance",
    tableName: "UserAttendances",
  }
);

User.hasMany(UserAttendance, { foreignKey: "userId", as: "attendances", constraints: false });
UserAttendance.belongsTo(User, { foreignKey: "userId", as: "user", constraints: false });

export class TeamBreakPolicy extends Model {
  public id!: string;
  public teamName!: string;
  public maxBreakMinutes!: number;
  public updatedByUserId!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

TeamBreakPolicy.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    teamName: { type: DataTypes.STRING, allowNull: false, unique: true },
    maxBreakMinutes: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 60 },
    updatedByUserId: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: "TeamBreakPolicy",
    tableName: "TeamBreakPolicies",
  }
);

export class ProjectSiteLocation extends Model {
  public id!: string;
  public name!: string;
  public code!: string | null;
  public region!: string;
  public zoneType!: string;
  public zoneLabel!: string | null;
  public baseDistanceKm!: number;
  public travelTimeHours!: number | null;
  public gateAccessProtocol!: string | null;
  public securityRequirements!: string | null;
  public mapLinkOrCoordinates!: string | null;
  public isQuickChip!: boolean;
  public sortOrder!: number;
  public isActive!: boolean;
  public createdAt!: Date;
  public updatedAt!: Date;
}

ProjectSiteLocation.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false, unique: true },
    code: { type: DataTypes.STRING, allowNull: true },
    region: { type: DataTypes.STRING, allowNull: false, defaultValue: "Eastern Province" },
    zoneType: { type: DataTypes.STRING, allowNull: false, defaultValue: "modon_industrial" },
    zoneLabel: { type: DataTypes.STRING, allowNull: true },
    baseDistanceKm: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 },
    travelTimeHours: { type: DataTypes.FLOAT, allowNull: true },
    gateAccessProtocol: { type: DataTypes.STRING, allowNull: true },
    securityRequirements: { type: DataTypes.TEXT, allowNull: true },
    mapLinkOrCoordinates: { type: DataTypes.TEXT, allowNull: true },
    isQuickChip: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    sortOrder: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
    isActive: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  {
    sequelize,
    modelName: "ProjectSiteLocation",
    tableName: "ProjectSiteLocations",
  }
);

export class SystemConfig extends Model {
  public key!: string;
  public value!: any;
  public updatedById!: string | null;
  public createdAt!: Date;
  public updatedAt!: Date;
}

SystemConfig.init(
  {
    key: { type: DataTypes.STRING, primaryKey: true, allowNull: false },
    value: { type: DataTypes.JSON, allowNull: false, defaultValue: {} },
    updatedById: { type: DataTypes.UUID, allowNull: true },
  },
  {
    sequelize,
    modelName: "SystemConfig",
    tableName: "SystemConfigs",
  }
);

export { sequelize };



