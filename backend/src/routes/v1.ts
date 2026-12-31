import { Router } from "express";
import cors from "cors";
import { register, login } from "../controllers/auth";
import { createPublicLead } from "../controllers/publicLeads";
import { authMiddleware, requireAdminOrManager, requireAdmin, requireInspectionApprover, requireWorkOrderManager } from "../middleware/auth";
import {
  getPipeline, moveDealStage, createDeal, getDeals, validateTransition,
  getOpportunities, getOpportunityById, createOpportunity, updateOpportunity, moveOpportunityStage,
  getPipelineStages, postOpportunityEvent, markOpportunityWon, markOpportunityLost,
  getOpportunityTimeline, getOpportunityNextAction, getOpportunityHealth, getOpportunityAiSummary
} from "../controllers/pipelineController";
import { getLeadActivities, createActivity, togglePinActivity, completeTask, getOverdueTasks } from "../controllers/activityController";
import {
  getLeads,
  createLead,
  getLead,
  updateLead,
  convertLead,
  handoffLead,
  qualifyLeadEndpoint,
  markLeadNotConverted,
  deleteLead,
  reassignLead,
  getLeadReassignmentHistory,
  getLeadDealForQuote,
  getDuplicateLeads,
  mergeLeads,
  clearUnreadCount,
  getLeadAiSummary,
  getLeadAccountHistory,
  getLeadContacts,
  updateTemperature,
  unlockTemperature,
  getLeadMissingInfo,
  requestMissingDetails,
  splitLeadFromMessage,
  triggerLeadEnrichment,
  findLeadContacts,
  getLeadDiscoveredContacts,
  recordWhatsAppConsent
} from "../controllers/leadController";
import { getPriceBookEntries, createPriceBookEntry, updatePriceBookEntry, deletePriceBookEntry, importPriceBookEntries, getPriceSuggestion, importPriceBookEntriesPreview, getCatalogCategories, getCatalogUoms, updateStorefrontVisibility } from '../controllers/priceBookController';
import {
  getProjectSiteLocations,
  getProjectSiteLocationById,
  createProjectSiteLocation,
  updateProjectSiteLocation,
  deleteProjectSiteLocation
} from "../controllers/projectLocationController";
import {
  getQuotes, getQuoteById, createQuote, updateQuote, getQuoteRecommendations, sendQuote, acceptQuote, rejectQuote, createQuoteRevision,
  getOpportunityQuotes, createOpportunityQuote, getPublicQuote, generateQuotePdf, signQuote, getQuoteHistoryByClient,
  getSimilarQuotesStats, getSimilarClientQuotes, markQuoteFinalAgreed, getQuoteDeliveryPreview, getQuoteDeliveries, recordDeliveryStatus,
  getPublicQuoteByToken, acceptPublicQuoteByToken, requestPublicQuoteChanges, expressPublicQuoteInterest
} from '../controllers/quoteController';
import { getInvoices, createInvoiceFromQuote, updateInvoiceStatus, generateInvoicePdf } from '../controllers/invoiceController';
import { getPurchaseOrders, getOrderById, createPurchaseOrder, updatePurchaseOrder, createOrderFromQuote, resolvePurchaseOrder } from '../controllers/purchaseOrderController';
import {
  getApprovals, updateApproval, getApprovalTiers, createApprovalTier, deleteApprovalTier, submitQuoteForApproval,
  getAdminApprovalPolicy, updateAdminApprovalPolicy, getSalesApprovalProfiles, upsertSalesApprovalProfile,
  getApprovalAuditLogs, evaluateQuote, approveQuoteDirectly
} from "../controllers/approvalController";
import { getDiscountPolicies, createDiscountPolicy, updateDiscountPolicy, deleteDiscountPolicy } from "../controllers/discountPolicyController";
import { getKpiDashboard, getManagementDashboard, getMyTodayDashboard, getMyHomeDashboard, getKpiTarget, updateKpiTarget, getActivitiesReports, getHomeDashboard } from '../controllers/dashboardController';
import { getAssignmentRules, createAssignmentRule, updateAssignmentRule, deleteAssignmentRule, getSalespersonsCapacities, balanceSalespersonsCapacities } from '../controllers/assignmentRuleController';
import { getAssignmentPolicy, updateAssignmentPolicy, getRepPerformanceProfiles, getAssignmentAudits, reassignLeadManually } from '../controllers/assignmentController';
import { getBundleTemplates, createBundleTemplate, deleteBundleTemplate } from '../controllers/bundleController';
import { exportLeads, exportQuotes, exportPurchaseOrders } from '../controllers/exportController';
import {
  getSalespersonsPerformance, createSalesperson, getSalespersonPerformanceDetails, getAllSalespersons, updateSalespersonCapacity,
  getSalespersonKpis, getTeamKpis, editKpiTarget, getKpiHistory, restoreKpiHistory, bulkAssignTargets, lockKpiTargets, approveKpiTargetChange,
  getOrgChartEmployees, updateRepTeamType, getManagerDirectTeam, getManagerStuckDeals
} from '../controllers/salespersonController';
import {
  getMyTodayAttendance,
  clockIn,
  clockOut,
  startBreak,
  endBreak,
  getDailyAttendanceRoster,
  getTeamBreakPolicies,
  updateTeamBreakPolicy,
  regularizeAttendance
} from '../controllers/attendanceController';
import {
  getRequirements, createRequirement, updateRequirement, deleteRequirement,
  getLineItems, createLineItem, updateLineItem, deleteLineItem,
  getConstructionItems, createConstructionItem, updateConstructionItem, deleteConstructionItem,
  getRequirementRollup, getPricingGrid, updateConstructionItemPricing
} from '../controllers/masterDataController';
import { getQuoteTemplates, createQuoteTemplate, parseReferenceDocument } from '../controllers/quoteTemplateController';
import { receiveInboundEmail } from "../controllers/emailController";
import { receiveMailgunWebhook } from "../controllers/emailWebhookController";
import { verifyInstagramWebhook, receiveInstagramMessage } from "../controllers/instagramController";
import { getAccounts, getAccountById, createAccount, updateAccount, getAccountEnrichment, enrichAccount } from "../controllers/accountController";
import { createSubscription, updateSubscription } from "../controllers/subscriptionController";
import { getContacts, getContactById, createContact, updateContact } from "../controllers/contactController";
import { getAssets, getAssetById, createAsset, updateAsset, deleteAsset } from "../controllers/assetController";
import {
  getFulfillments,
  getFulfillmentById,
  getFulfillmentByOrderId,
  changeFulfillmentStatus,
  updateFulfillmentItemStatus
} from "../controllers/fulfillmentController";
import {
  getCampaigns,
  exportCampaigns,
  exportCampaignLeads,
  getCampaignTimeseries,
  getCampaignById,
  createCampaign,
  updateCampaign,
  deleteCampaign,
  createCampaignAd,
  updateCampaignAd,
  deleteCampaignAd,
  getCampaignLeads,
  getCampaignOpportunities,
  getCampaignPerformanceReport
} from "../controllers/campaignController";
import {
  getLeadAttribution,
  getLeadAttributionHistory,
  recordManualTouch,
  getLeadSourceAnalytics,
  getCampaignsAnalytics,
  getAttributionTaxonomy
} from "../controllers/attributionController";
import {
  getCampaignMessageConfigHandler,
  getCampaignSendModeHandler,
  updateCampaignSendModeHandler,
  getCampaignMessages,
  getCampaignMessageById,
  getCampaignMessageStatsHandler,
  createCampaignMessage,
  updateCampaignMessage,
  deleteCampaignMessage,
  previewAudience,
  sendCampaignMessage,
  resumeCampaignMessage,
  getCampaignMessageRecipients,
  pauseCampaignMessageHandler,
  cancelCampaignMessageHandler,
  unscheduleCampaignMessageHandler,
  trackPixel,
  trackClick,
  uploadCampaignAsset,
  serveCampaignAsset,
  sendTestCampaignEmail,
  generateCampaignPosterHandler,
  getWhatsAppTemplatesHandler,
  getPublicOfferHandler,
  confirmPublicOfferHandler,
  getPublicCatalogHandler,
  submitPublicCatalogQuoteHandler,
  getCampaignOfferConfigHandler,
  updateCampaignOfferConfigHandler,
  getStorefrontDefaultHeroHandler,
  updateStorefrontDefaultHeroHandler,
  getStorefrontCategoryImagesHandler,
  updateStorefrontCategoryImagesHandler,
  getPublicCampaignStorefrontHandler,
  submitPublicCampaignStorefrontQuoteHandler
} from "../controllers/campaignMessageController";

import { getLeadSources, createLeadSource, updateLeadSource, deleteLeadSource } from "../controllers/leadSourceController";
import { queryAiReport } from "../controllers/aiReportController";
import { parseVoiceLead } from "../controllers/voiceLeadController";
import { getMySettings, updateMySettings, getMyTeam, reassignTeamManager, updateDealValueCutoff, updateAvailability } from "../controllers/userSettingsController";
import { getKpiMasters, createKpiMaster, updateKpiMaster, deleteKpiMaster } from "../controllers/kpiMasterController";
import { getGmailAuthUrl, connectGmail, getGmailStatus, disconnectGmail, syncGmail } from "../controllers/gmailController";
import { getTasks, createTask, updateTaskStatus } from "../controllers/taskController";
import { getCallLogs, createCallLog } from "../controllers/callLogController";
import { getDocuments, createDocument } from "../controllers/documentController";
import { getMeetings, createMeeting } from "../controllers/meetingController";
import { getEmailMessages, sendEmailMessage } from "../controllers/emailMessageController";
import { globalSearch } from "../controllers/searchController";
import { getAutomationRules, createAutomationRule, updateAutomationRule, deleteAutomationRule } from "../controllers/automationController";
import { getTelephonyStatus, initiateCall } from "../controllers/telephonyController";
import { getDealMilestones, toggleDealMilestone, createDealMilestone } from "../controllers/milestoneController";
import whatsappRoutes from "./whatsappRoutes";
import {
  getCoachingNotes, createCoachingNote, markCoachingNoteRead, getAuthoredCoachingNotes,
  getStaleDeal, getQuoteExpiry, getTopAccounts, getCustomerBirthdays, getWinCelebrations
} from "../controllers/coachingNotesController";
import { getDealOwners, updateDealOwners, getWorkspaceSetting, updateWorkspaceSetting } from "../controllers/dealOwnerController";
import {
  autoAssignDealHandler,
  reassignDeal,
  getDealReassignmentHistory,
  getDealAssignmentCutoffs,
  updateDealAssignmentCutoffs,
  getFlaggedDeals
} from "../controllers/dealAssignmentController";
import {
  getHandoffMessages,
  sendHandoffMessage,
  updateHandoffMessage,
  deleteHandoffMessage
} from "../controllers/handoffMessageController";
import {
  getManagerTeamHandler,
  getDealSplitsHandler,
  setDealSplitsHandler,
  deleteDealSplitsHandler,
  getStuckDealsHandler
} from "../controllers/dealSplitController";
import { createPayment, getPaymentsForInvoice } from "../controllers/paymentController";
import { createSupportTicket, listSupportTickets, getSupportTicketById, updateSupportTicket } from "../controllers/supportTicketController";
import { getInvoiceById } from "../controllers/invoiceController";
import {
  getWorkOrders,
  createWorkOrder,
  getWorkOrderById,
  updateWorkOrder,
  getWorkOrderAppointments,
  createWorkOrderAppointment,
  updateWorkOrderAppointment,
  createWorkOrderLineItem,
  deleteWorkOrderLineItem,
  getWorkOrderNotifications,
  resendWorkOrderNotificationEndpoint,
  getWorkOrderFeedbacks,
  createDraftInvoiceFromWorkOrder
} from "../controllers/workOrderController";
import {
  getPublicFeedbackByToken,
  submitPublicFeedbackByToken
} from "../controllers/workOrderFeedbackController";
import {
  getServiceResources,
  createServiceResource,
  updateServiceResource,
  getAvailableUsersForResource,
  getResourceAbsences,
  createResourceAbsence,
  deleteResourceAbsence,
  getRecommendedTechnicians
} from "../controllers/serviceResourceController";

const router = Router();

// ==========================================
// PUBLIC ROUTES
// ==========================================

// Public routes
/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       201:
 *         description: User registered successfully
 */
router.post("/auth/register", register);

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login and get a JWT token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               email:
 *                 type: string
 *               password:
 *                 type: string
 *     responses:
 *       200:
 *         description: Successful login
 */

/**
 * @swagger
 * /public/leads:
 *   post:
 *     summary: Capture a lead from a public source (e.g. website, social media)
 *     tags: [Public]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *               source:
 *                 type: string
 *     responses:
 *       201:
 *         description: Lead captured successfully
 */
import express from "express";
import multer from "multer";
const upload = multer();

const { leadSecurityPipeline } = require("../lead-security-layer");

router.options("/public/leads", (req, res) => {
  const origin = req.headers.origin || "*";
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept");
  res.setHeader("Access-Control-Max-Age", "86400");
  return res.status(204).end();
});

router.post(
  "/public/leads",
  (req, res, next) => {
    const origin = req.headers.origin || "*";
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With, Accept");
    (req as any).leadSource = req.body?.source || "Website";
    next();
  },
  ...leadSecurityPipeline(),
  createPublicLead
);
router.post(
  "/emails/inbound",
  express.urlencoded({ extended: true }),
  upload.any(),
  receiveInboundEmail
);

// Instagram & WhatsApp Webhook Channels (Public for Meta Verification & Webhook Ingestion)
router.get("/instagram/webhook", verifyInstagramWebhook);
router.post("/instagram/webhook", receiveInstagramMessage);
router.use("/whatsapp", whatsappRoutes);

import { rateLimiter } from "../lead-security-layer/rateLimit";
import { renderUnsubscribePage, handleUnsubscribe } from "../controllers/leadController";
router.post("/webhooks/mailgun", rateLimiter, receiveMailgunWebhook);
router.get("/leads/unsubscribe/:id", rateLimiter, renderUnsubscribePage);
router.post("/leads/unsubscribe/:id", rateLimiter, handleUnsubscribe);

import { trackEmailOpen, getAbTestStats, declareWinner } from "../controllers/messageTemplateController";
router.get("/message-templates/track/:id", trackEmailOpen);
router.get("/campaign-messages/track/:recipientId", trackPixel);
router.get("/campaign-messages/click/:recipientId", trackClick);
router.get("/campaign-assets/:filename", serveCampaignAsset);

// Special KPI endpoints for dashboard mock (Public for preview)
router.get("/kpis/salesperson", async (req, res) => {
  res.json({ sales: 12000, pipeline: 45000, meetings: 4, winRate: 65 });
});
router.get("/kpis/management", async (req, res) => {
  res.json({ totalRevenue: 1200000, activeDeals: 34, topPerformer: "Jane Doe" });
});

router.get("/public/quotes/:id", getPublicQuote);
router.get("/quotes/:id/public", getPublicQuote);
router.post("/public/quotes/:id/sign", signQuote);

// Customer-Facing Token-Based Quote Review & Acceptance Portal
router.get("/public/quotes/by-token/:token", getPublicQuoteByToken);
router.post("/public/quotes/by-token/:token/accept", acceptPublicQuoteByToken);
router.post("/public/quotes/by-token/:token/request-changes", requestPublicQuoteChanges);
router.post("/public/quotes/by-token/:token/express-interest", expressPublicQuoteInterest);

// Customer-Facing Token-Based Service Feedback Portal
router.get("/public/feedback/:token", rateLimiter, getPublicFeedbackByToken);
router.post("/public/feedback/:token", rateLimiter, submitPublicFeedbackByToken);

// Customer-Facing Token-Based 1-Click CX Campaign Offer Portal & Public Catalog Storefront
router.get("/public/offer/:token", rateLimiter, getPublicOfferHandler);
router.post("/public/offer/:token/confirm", rateLimiter, confirmPublicOfferHandler);
router.get("/public/catalog", rateLimiter, getPublicCatalogHandler);
router.post("/public/catalog/quote", rateLimiter, submitPublicCatalogQuoteHandler);
router.get("/public/campaign/:code", rateLimiter, getPublicCampaignStorefrontHandler);
router.post("/public/campaign/:code/quote", rateLimiter, submitPublicCampaignStorefrontQuoteHandler);

// ==========================================
// QUOTE TEMPLATES & AI VISION PARSER
// ==========================================
router.get("/quote-templates", authMiddleware, getQuoteTemplates);
router.post("/quote-templates", authMiddleware, createQuoteTemplate);
router.post("/quote-templates/parse-reference", authMiddleware, upload.single("document"), parseReferenceDocument);

// ==========================================
// DEV ROUTES
// ==========================================
import { processGmailConnector, processMetaConnector, processLinkedInConnector } from "../services/leadIngestion";

if (process.env.NODE_ENV !== "production") {
  router.post("/dev/simulate-gmail-lead", async (_req, res) => {
    try {
      const leadId = await processGmailConnector();
      res.json({ leadId });
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to simulate Gmail lead" });
    }
  });

  router.post("/dev/simulate-meta-lead", async (_req, res) => {
    try {
      const leadId = await processMetaConnector();
      res.json({ leadId });
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to simulate Meta lead" });
    }
  });

  router.post("/dev/simulate-linkedin-lead", async (_req, res) => {
    try {
      const leadId = await processLinkedInConnector();
      res.json({ leadId });
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to simulate LinkedIn lead" });
    }
  });
}

// ==========================================
// AUTH
// ==========================================
import rateLimit from "express-rate-limit";

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 25, // max 25 auth attempts per IP per 15 min
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  message: { error: "Too many authentication attempts. Please try again in 15 minutes." },
});

router.post("/auth/register", authRateLimiter, register);
router.post("/auth/login", authRateLimiter, login);
if (process.env.NODE_ENV !== "production") {
  router.post("/auth/setup-test-users", async (req, res) => {
    try {
      const { User } = require("@nexus-crm/database");
      const bcrypt = require("bcrypt");
      const hashedPassword = await bcrypt.hash("TestPassword123!", 10);
      
      let s1: any = await User.findOne({ where: { email: "salesman1@nexus.com" } });
      if (s1) await s1.update({ isAvailable: true, password: hashedPassword });
      
      let s2: any = await User.findOne({ where: { email: "salesman2@nexus.com" } });
      if (s2) {
        await s2.update({ isAvailable: true, dealValueCutoff: null, maxOpenDeals: null, password: hashedPassword });
      }
      
      return res.json({ message: "Test users activated", salesman1: s1?.email, salesman2: s2?.email });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });
}

// WhatsApp Router (contains public /webhook and protected /send, /conversations, /messages)
router.use("/whatsapp", whatsappRoutes);

// Protect all following routes
router.use(authMiddleware);

import { createApproval } from '../controllers/approvalController';
import { getNotifications, markAsRead, markAllAsRead } from '../controllers/notificationController';
import { getMessageTemplates, getMessageTemplateById, createMessageTemplate, updateMessageTemplate, deleteMessageTemplate } from '../controllers/messageTemplateController';
// ==========================================
// LEADS
// ==========================================
router.get("/leads/duplicates", authMiddleware, getDuplicateLeads);
router.post("/leads/merge", authMiddleware, mergeLeads);
/**
 * @swagger
 * /leads:
 *   get:
 *     summary: Get a list of all leads
 *     tags: [Leads]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: A list of leads
 *   post:
 *     summary: Create a new lead manually
 *     tags: [Leads]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               firstName:
 *                 type: string
 *               lastName:
 *                 type: string
 *               email:
 *                 type: string
 *     responses:
 *       201:
 *         description: Lead created
 */
router.get("/leads", authMiddleware, getLeads);
router.post("/leads", authMiddleware, createLead);
router.get("/leads/:id", authMiddleware, getLead);
router.put("/leads/:id", authMiddleware, updateLead);
router.patch("/leads/:id", authMiddleware, updateLead);
router.post("/leads/:id/qualify", authMiddleware, qualifyLeadEndpoint);
router.post("/leads/:id/convert", authMiddleware, convertLead);
router.post("/leads/:id/handoff", authMiddleware, handoffLead);
router.post("/leads/:id/not-converted", authMiddleware, markLeadNotConverted);
router.post("/leads/:id/temperature", authMiddleware, updateTemperature);
router.post("/leads/:id/temperature/unlock", authMiddleware, unlockTemperature);
router.delete("/leads/:id", authMiddleware, deleteLead);
router.put("/leads/:id/reassign", authMiddleware, reassignLead);
router.get("/leads/:id/ai-summary", authMiddleware, getLeadAiSummary);
router.get("/leads/:id/account-history", authMiddleware, getLeadAccountHistory);
router.get("/leads/:id/reassignment-history", authMiddleware, getLeadReassignmentHistory);
router.get("/leads/:id/deal-for-quote", authMiddleware, getLeadDealForQuote);
router.get("/leads/:id/contacts", authMiddleware, getLeadContacts);
router.put("/leads/:id/clear-unread", authMiddleware, clearUnreadCount);
router.get("/leads/:id/missing-info", authMiddleware, getLeadMissingInfo);
router.post("/leads/:id/request-details", authMiddleware, requestMissingDetails);
router.post("/leads/:id/split-from-message", authMiddleware, splitLeadFromMessage);
router.post("/leads/:id/enrich", authMiddleware, triggerLeadEnrichment);
router.post("/leads/:id/find-contacts", authMiddleware, findLeadContacts);
router.get("/leads/:id/discovered-contacts", authMiddleware, getLeadDiscoveredContacts);
router.post("/leads/:id/whatsapp-consent", authMiddleware, recordWhatsAppConsent);

// ==========================================
// OPPORTUNITIES / DEALS
// ==========================================
router.get("/deals", authMiddleware, getDeals);
router.get("/deals/flagged", authMiddleware, getFlaggedDeals);
router.post("/deals/:dealId/auto-assign", authMiddleware, autoAssignDealHandler);
router.post("/deals/:dealId/reassign", authMiddleware, reassignDeal);
router.get("/deals/:dealId/reassignment-history", authMiddleware, getDealReassignmentHistory);

// Deal Commission Splits
router.get("/deals/:dealId/splits", authMiddleware, getDealSplitsHandler);
router.put("/deals/:dealId/splits", authMiddleware, setDealSplitsHandler);
router.delete("/deals/:dealId/splits", authMiddleware, deleteDealSplitsHandler);

// Manager Team Routes
router.get("/manager/team", authMiddleware, getManagerTeamHandler);
router.get("/manager/stuck-deals", authMiddleware, getStuckDealsHandler);

// Deal Assignment Settings
router.get("/settings/deal-assignment-cutoffs", authMiddleware, getDealAssignmentCutoffs);
router.put("/settings/deal-assignment-cutoffs/:userId", authMiddleware, updateDealAssignmentCutoffs);
router.get("/opportunities", authMiddleware, getOpportunities);
router.get("/opportunities/:id", authMiddleware, getOpportunityById);
router.post("/opportunities", authMiddleware, createOpportunity);
router.put("/opportunities/:id", authMiddleware, updateOpportunity);
router.patch("/opportunities/:id", authMiddleware, updateOpportunity);
router.post("/opportunities/:id/stage", authMiddleware, moveOpportunityStage);
router.post("/opportunities/:id/convert-from-lead", authMiddleware, convertLead);
router.get("/opportunities/:id/quotes", authMiddleware, getOpportunityQuotes);
router.post("/opportunities/:id/quotes", authMiddleware, createOpportunityQuote);

// Automated Opportunity Lifecycle Routes
router.post("/opportunities/:id/events", authMiddleware, postOpportunityEvent);
router.post("/opportunities/:id/mark-won", authMiddleware, markOpportunityWon);
router.post("/opportunities/:id/mark-lost", authMiddleware, markOpportunityLost);
router.get("/opportunities/:id/timeline", authMiddleware, getOpportunityTimeline);
router.get("/opportunities/:id/next-action", authMiddleware, getOpportunityNextAction);
router.get("/opportunities/:id/health", authMiddleware, getOpportunityHealth);
router.get("/opportunities/:id/ai-summary", authMiddleware, getOpportunityAiSummary);

router.get("/pipeline", authMiddleware, getPipeline);
router.get("/pipeline-stages", authMiddleware, getPipelineStages);
router.get("/pipeline/stages", authMiddleware, getPipelineStages);
router.post("/pipeline/deals", authMiddleware, createDeal);
router.put("/pipeline/deals/:id/stage", authMiddleware, moveDealStage);
router.post("/pipeline/validate-transition", authMiddleware, validateTransition);

// ==========================================
// QUOTES
// ==========================================
router.get("/quotes/recommendations", authMiddleware, getQuoteRecommendations);
// Quotes endpoints
router.get("/quotes/history/similar-clients", getSimilarClientQuotes);
router.get("/quotes/history/client/:leadId", getQuoteHistoryByClient);
router.get("/quotes/history/similar/:productId", authMiddleware, getSimilarQuotesStats);
router.get("/quotes/:id/public", getPublicQuote);
router.get("/quotes/:id/delivery-channel", authMiddleware, getQuoteDeliveryPreview);
router.get("/quotes/:id/deliveries", authMiddleware, getQuoteDeliveries);
router.post("/quotes/:id/delivery-status", authMiddleware, recordDeliveryStatus);
router.get("/quotes/:id/pdf", authMiddleware, generateQuotePdf);
router.get("/quotes", authMiddleware, getQuotes);
router.post("/quotes", authMiddleware, createQuote);
router.get("/quotes/:id", authMiddleware, getQuoteById);
router.put("/quotes/:id", authMiddleware, updateQuote);
router.patch("/quotes/:id", authMiddleware, updateQuote);
router.post("/quotes/:id/create-revision", authMiddleware, createQuoteRevision);
router.post("/quotes/:id/mark-final", authMiddleware, markQuoteFinalAgreed);
router.put("/quotes/:id/final", authMiddleware, markQuoteFinalAgreed);
router.post("/quotes/:id/send", authMiddleware, sendQuote);
router.post("/quotes/:id/accept", authMiddleware, acceptQuote);
router.post("/quotes/:id/reject", authMiddleware, rejectQuote);
router.post("/quotes/:id/submit-approval", authMiddleware, submitQuoteForApproval);
router.post("/approvals/quotes/:id/submit", authMiddleware, submitQuoteForApproval);

// ==========================================
// INVOICES & PAYMENTS
// ==========================================
router.get("/invoices", authMiddleware, getInvoices);
router.get("/invoices/:id", authMiddleware, getInvoiceById);
router.post("/invoices/from-quote", authMiddleware, createInvoiceFromQuote);
router.put("/invoices/:id/status", authMiddleware, updateInvoiceStatus);
router.get("/invoices/:id/pdf", authMiddleware, generateInvoicePdf);
router.get("/invoices/:invoiceId/payments", authMiddleware, getPaymentsForInvoice);
router.post("/invoices/:invoiceId/payments", authMiddleware, createPayment);

// ==========================================
// PRICE BOOK
// ==========================================
router.get("/price-book/categories", authMiddleware, getCatalogCategories);
router.get("/price-book/uoms", authMiddleware, getCatalogUoms);
router.get("/price-book", authMiddleware, getPriceBookEntries);
router.post("/price-book", authMiddleware, createPriceBookEntry);
router.post("/price-book/import-preview", authMiddleware, importPriceBookEntriesPreview);
router.post("/price-book/import", authMiddleware, importPriceBookEntries);
router.post("/price-book/storefront-visibility", authMiddleware, updateStorefrontVisibility);
router.get("/price-book/category-images", authMiddleware, getStorefrontCategoryImagesHandler);
router.put("/price-book/category-images", authMiddleware, updateStorefrontCategoryImagesHandler);
router.post("/price-book/upload-image", authMiddleware, upload.single("image"), uploadCampaignAsset);
router.get("/price-book/suggest/:id", authMiddleware, getPriceSuggestion);
router.put("/price-book/:id", authMiddleware, updatePriceBookEntry);
router.delete("/price-book/:id", authMiddleware, deletePriceBookEntry);

// ==========================================
// ORDERS / PURCHASE ORDERS
// ==========================================
router.get("/orders", authMiddleware, getPurchaseOrders);
router.get("/orders/:id", authMiddleware, getOrderById);
router.post("/orders/from-quote/:quoteId", authMiddleware, createOrderFromQuote);
router.post("/orders", authMiddleware, createPurchaseOrder);
router.get("/purchase-orders", authMiddleware, getPurchaseOrders);
router.post("/purchase-orders", authMiddleware, createPurchaseOrder);
router.put("/purchase-orders/:id", authMiddleware, updatePurchaseOrder);
router.post("/purchase-orders/:id/resolve", authMiddleware, resolvePurchaseOrder);
router.put("/purchase-orders/:id/resolve", authMiddleware, resolvePurchaseOrder);
router.get("/orders/:id/fulfillment", authMiddleware, getFulfillmentByOrderId);

// ==========================================
// SUPPLY & FULFILLMENT
// ==========================================
router.get("/fulfillments", authMiddleware, getFulfillments);
router.get("/fulfillments/:id", authMiddleware, getFulfillmentById);
router.patch("/fulfillments/:id/status", authMiddleware, changeFulfillmentStatus);
router.put("/fulfillments/:id/status", authMiddleware, changeFulfillmentStatus);
router.patch("/fulfillments/items/:itemId", authMiddleware, updateFulfillmentItemStatus);

// ==========================================
// APPROVALS
// ==========================================
router.get("/approvals", authMiddleware, getApprovals);
router.post("/approvals", authMiddleware, createApproval);
router.put("/approvals/:id", authMiddleware, updateApproval);

// ADMIN APPROVAL POLICY — strictly restricted to role: admin (UI and API)
router.get("/approval-policy", authMiddleware, requireAdmin, getAdminApprovalPolicy);
router.put("/approval-policy", authMiddleware, requireAdmin, updateAdminApprovalPolicy);

// SALES APPROVAL PROFILES
router.get("/sales-approval-profiles", authMiddleware, requireAdminOrManager, getSalesApprovalProfiles);
router.post("/sales-approval-profiles", authMiddleware, requireAdminOrManager, upsertSalesApprovalProfile);
router.post("/approvals/profiles", authMiddleware, requireAdminOrManager, upsertSalesApprovalProfile);

// APPROVAL AUDIT LOGS — all roles allowed; controller scopes reps to own records
router.get("/approval-audit-logs", authMiddleware, getApprovalAuditLogs);

// QUOTE EVALUATION & DIRECT APPROVALS
router.post("/quotes/preview/evaluate-approval", authMiddleware, evaluateQuote);
router.get("/quotes/:id/evaluate-approval", authMiddleware, evaluateQuote);
router.post("/quotes/:id/evaluate-approval", authMiddleware, evaluateQuote);
router.post("/quotes/:id/approve-direct", authMiddleware, approveQuoteDirectly);
router.post("/approvals/quotes/:id/approve", authMiddleware, approveQuoteDirectly);

// ==========================================
// APPROVAL TIERS
// ==========================================
router.get("/approval-tiers", authMiddleware, getApprovalTiers);
router.post("/approval-tiers", authMiddleware, createApprovalTier);
router.delete("/approval-tiers/:id", authMiddleware, deleteApprovalTier);

// ==========================================
// DASHBOARDS
// ==========================================
router.get("/dashboard/kpi", authMiddleware, getKpiDashboard);
router.get("/dashboard/kpi-target", authMiddleware, getKpiTarget);
router.put("/dashboard/kpi-target", authMiddleware, updateKpiTarget);
router.get("/dashboard/management", authMiddleware, getManagementDashboard);
router.get("/dashboard/today", authMiddleware, getMyTodayDashboard);
router.get("/dashboard/home", authMiddleware, getMyHomeDashboard);
router.get("/dashboard/activities-reports", authMiddleware, getActivitiesReports);
router.get("/salespersons", authMiddleware, getAllSalespersons);
router.get("/salespersons/performance", authMiddleware, getSalespersonsPerformance);
router.get("/salespersons/org-chart", authMiddleware, getOrgChartEmployees);
router.get("/salespersons/:id/performance", authMiddleware, getSalespersonPerformanceDetails);
router.post("/salespersons", authMiddleware, createSalesperson);
router.put("/salespersons/:id/capacity", authMiddleware, updateSalespersonCapacity);
router.put("/salespersons/:id", authMiddleware, updateSalespersonCapacity);
router.patch("/salespersons/:id", authMiddleware, updateSalespersonCapacity);
router.patch("/users/:id/team-type", authMiddleware, updateRepTeamType);
router.put("/users/:id/team-type", authMiddleware, updateRepTeamType);
router.patch("/salespersons/:id/team-type", authMiddleware, updateRepTeamType);
router.put("/salespersons/:id/team-type", authMiddleware, updateRepTeamType);
router.get("/manager/team", authMiddleware, getManagerDirectTeam);
router.get("/manager/stuck-deals", authMiddleware, getManagerStuckDeals);

// Daily Attendance Clock-in, Break Punching & Team Policies
router.get("/attendance/today", authMiddleware, getMyTodayAttendance);
router.post("/attendance/clock-in", authMiddleware, clockIn);
router.post("/attendance/clock-out", authMiddleware, clockOut);
router.post("/attendance/break-start", authMiddleware, startBreak);
router.post("/attendance/break-end", authMiddleware, endBreak);
router.get("/attendance/roster", authMiddleware, getDailyAttendanceRoster);
router.get("/attendance/break-policies", authMiddleware, getTeamBreakPolicies);
router.put("/attendance/break-policy", authMiddleware, updateTeamBreakPolicy);
router.post("/attendance/regularize", authMiddleware, regularizeAttendance);

// KPI Target Management
router.get("/salespersons/kpis", authMiddleware, getTeamKpis);
router.get("/salespersons/:id/kpis", authMiddleware, getSalespersonKpis);
router.put("/kpis/target/:kpiId", authMiddleware, editKpiTarget);
router.get("/kpis/target/:kpiId/history", authMiddleware, getKpiHistory);
router.post("/kpis/history/:historyId/restore", authMiddleware, restoreKpiHistory);
router.post("/kpis/bulk-assign", authMiddleware, bulkAssignTargets);
router.post("/kpis/lock", authMiddleware, lockKpiTargets);
router.post("/kpis/approve", authMiddleware, approveKpiTargetChange);

// ==========================================
// ASSIGNMENT RULES
// ==========================================
router.get("/assignment-rules/capacities", authMiddleware, getSalespersonsCapacities);
router.post("/assignment-rules/balance-capacity", authMiddleware, balanceSalespersonsCapacities);
router.get("/assignment-rules", authMiddleware, getAssignmentRules);
router.post("/assignment-rules", authMiddleware, createAssignmentRule);
router.put("/assignment-rules/:id", authMiddleware, updateAssignmentRule);
router.delete("/assignment-rules/:id", authMiddleware, deleteAssignmentRule);

// Performance-Aware Assignment Policy, Profiles, Audits & Overrides
router.get("/assignment/policy", authMiddleware, getAssignmentPolicy);
router.put("/assignment/policy", authMiddleware, updateAssignmentPolicy);
router.get("/assignment/rep-profiles", authMiddleware, getRepPerformanceProfiles);
router.get("/assignment/audits", authMiddleware, getAssignmentAudits);
router.post("/assignment/reassign", authMiddleware, reassignLeadManually);

// ==========================================
// ==========================================
// NOTIFICATIONS
// ==========================================
router.get("/notifications", authMiddleware, getNotifications);
router.put("/notifications/:id/read", authMiddleware, markAsRead);
router.post("/notifications/read-all", authMiddleware, markAllAsRead);

// MESSAGE TEMPLATES
// ==========================================
router.get("/message-templates", authMiddleware, getMessageTemplates);
router.get("/message-templates/:id", authMiddleware, getMessageTemplateById);
router.get("/message-templates/:id/ab-test-stats", authMiddleware, getAbTestStats);
// Write operations are restricted to admin / director / manager — reps must not edit Content SIDs
router.post("/message-templates/:id/declare-winner", authMiddleware, requireAdminOrManager, declareWinner);
router.post("/message-templates", authMiddleware, requireAdminOrManager, createMessageTemplate);
router.put("/message-templates/:id", authMiddleware, requireAdminOrManager, updateMessageTemplate);
router.delete("/message-templates/:id", authMiddleware, requireAdminOrManager, deleteMessageTemplate);

// ==========================================
// BUNDLE TEMPLATES
// ==========================================
router.get("/bundle-templates", authMiddleware, getBundleTemplates);
router.post("/bundle-templates", authMiddleware, createBundleTemplate);
router.delete("/bundle-templates/:id", authMiddleware, deleteBundleTemplate);

// ==========================================
// EXPORTS
// ==========================================
router.get("/exports/leads", authMiddleware, exportLeads);
router.get("/exports/quotes", authMiddleware, exportQuotes);
router.get("/exports/purchase-orders", authMiddleware, exportPurchaseOrders);

// ==========================================
// MASTER DATA
// ==========================================
router.get("/master-data/locations", authMiddleware, getProjectSiteLocations);
router.get("/master-data/locations/:id", authMiddleware, getProjectSiteLocationById);
router.post("/master-data/locations", authMiddleware, createProjectSiteLocation);
router.put("/master-data/locations/:id", authMiddleware, updateProjectSiteLocation);
router.delete("/master-data/locations/:id", authMiddleware, deleteProjectSiteLocation);

router.get("/master-data/requirements", authMiddleware, getRequirements);
router.post("/master-data/requirements", authMiddleware, createRequirement);
router.put("/master-data/requirements/:id", authMiddleware, updateRequirement);
router.delete("/master-data/requirements/:id", authMiddleware, deleteRequirement);
router.get("/master-data/requirements/:id/rollup", authMiddleware, getRequirementRollup);

router.get("/master-data/line-items", authMiddleware, getLineItems);
router.post("/master-data/line-items", authMiddleware, createLineItem);
router.put("/master-data/line-items/:id", authMiddleware, updateLineItem);
router.delete("/master-data/line-items/:id", authMiddleware, deleteLineItem);

router.get("/master-data/construction-items", authMiddleware, getConstructionItems);
router.post("/master-data/construction-items", authMiddleware, createConstructionItem);
router.put("/master-data/construction-items/:id", authMiddleware, updateConstructionItem);
router.delete("/master-data/construction-items/:id", authMiddleware, deleteConstructionItem);

router.get("/master-data/pricing", authMiddleware, getPricingGrid);
router.patch("/master-data/pricing/:id", authMiddleware, updateConstructionItemPricing);

router.get("/master-data/kpis", authMiddleware, getKpiMasters);
router.post("/master-data/kpis", authMiddleware, createKpiMaster);
router.put("/master-data/kpis/:id", authMiddleware, updateKpiMaster);
router.delete("/master-data/kpis/:id", authMiddleware, deleteKpiMaster);

router.get("/master-data/discount-rules", authMiddleware, getDiscountPolicies);
router.post("/master-data/discount-rules", authMiddleware, createDiscountPolicy);
router.put("/master-data/discount-rules/:id", authMiddleware, updateDiscountPolicy);
router.delete("/master-data/discount-rules/:id", authMiddleware, deleteDiscountPolicy);

// ==========================================
// CUSTOMERS & ACCOUNTS
// ==========================================
router.get("/accounts", authMiddleware, getAccounts);
router.post("/accounts", authMiddleware, createAccount);
router.get("/accounts/:id/enrichment", authMiddleware, getAccountEnrichment);
router.post("/accounts/:id/enrichment", authMiddleware, enrichAccount);
router.post("/accounts/:id/enrich", authMiddleware, enrichAccount);
router.get("/accounts/:id", authMiddleware, getAccountById);
router.put("/accounts/:id", authMiddleware, updateAccount);

// Subscriptions
router.post("/accounts/:accountId/subscriptions", authMiddleware, createSubscription);
router.put("/subscriptions/:id", authMiddleware, updateSubscription);

router.get("/customers", authMiddleware, getAccounts);
router.post("/customers", authMiddleware, createAccount);
router.get("/customers/:id", authMiddleware, getAccountById);

// Contacts
router.get("/contacts", authMiddleware, getContacts);
router.get("/contacts/:id", authMiddleware, getContactById);
router.post("/contacts", authMiddleware, createContact);
router.put("/contacts/:id", authMiddleware, updateContact);

// ==========================================
// USER SETTINGS & PROFILE
// ==========================================
router.get("/my-settings", authMiddleware, getMySettings);
router.put("/my-settings", authMiddleware, updateMySettings);
router.get("/users/settings", authMiddleware, getMySettings);
router.put("/users/settings", authMiddleware, updateMySettings);
router.put("/settings/availability", authMiddleware, updateAvailability);
router.put("/salespersons/:id/availability", authMiddleware, updateAvailability);
router.post("/salespersons/reassign-absent", authMiddleware, async (req, res) => {
  try {
    const { checkAndReassignAllAbsentReps } = require("../services/absenceReassignmentService");
    const count = await checkAndReassignAllAbsentReps();
    res.json({ message: "Absence re-assignment completed", totalTransferred: count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ==========================================
// ASSETS / EQUIPMENT TRACKING
// ==========================================
router.get("/assets", authMiddleware, getAssets);
router.get("/assets/:id", authMiddleware, getAssetById);
router.post("/assets", authMiddleware, createAsset);
router.put("/assets/:id", authMiddleware, updateAsset);
router.delete("/assets/:id", authMiddleware, deleteAsset);

// ==========================================
// LEAD SOURCES
// ==========================================
router.get("/lead-sources", authMiddleware, getLeadSources);
router.post("/lead-sources", authMiddleware, createLeadSource);
router.put("/lead-sources/:id", authMiddleware, updateLeadSource);
router.delete("/lead-sources/:id", authMiddleware, deleteLeadSource);

// ==========================================
// AI REPORTS
// ==========================================
router.post("/ai-reports/query", authMiddleware, queryAiReport);

// ==========================================
// VOICE LEAD CAPTURE
// ==========================================
router.post("/leads/parse-voice", authMiddleware, parseVoiceLead);

// ==========================================
// SETTINGS & TEAM
// ==========================================
router.get("/users/me/settings", authMiddleware, getMySettings);
router.put("/users/me/settings", authMiddleware, updateMySettings);
router.get("/users/me/team", authMiddleware, getMyTeam);
router.put("/users/team/reassign", authMiddleware, reassignTeamManager);
router.put("/users/:id/cutoff", authMiddleware, updateDealValueCutoff);

// Gmail Connector
router.get("/gmail/auth-url", authMiddleware, getGmailAuthUrl);
router.post("/gmail/connect", authMiddleware, connectGmail);
router.get("/gmail/status", authMiddleware, getGmailStatus);
router.post("/gmail/disconnect", authMiddleware, disconnectGmail);
router.post("/gmail/sync", authMiddleware, syncGmail);

// ==========================================
// ENTERPRISE CRM WORKSPACE ENDPOINTS
// ==========================================
router.get("/tasks", authMiddleware, getTasks);
router.post("/tasks", authMiddleware, createTask);
router.put("/tasks/:id/status", authMiddleware, updateTaskStatus);

router.get("/call-logs", authMiddleware, getCallLogs);
router.post("/call-logs", authMiddleware, createCallLog);

router.get("/documents", authMiddleware, getDocuments);
router.post("/documents", authMiddleware, createDocument);

router.get("/meetings", authMiddleware, getMeetings);
router.post("/meetings", authMiddleware, createMeeting);

router.get("/email-messages", authMiddleware, getEmailMessages);
router.post("/email-messages", authMiddleware, sendEmailMessage);

router.get("/search", authMiddleware, globalSearch);

// ==========================================
// AUTOMATIONS (STATUS-CHANGE RULE BUILDER)
// ==========================================
router.get("/automations", authMiddleware, getAutomationRules);
router.post("/automations", authMiddleware, createAutomationRule);
router.put("/automations/:id", authMiddleware, updateAutomationRule);
router.delete("/automations/:id", authMiddleware, deleteAutomationRule);

// ==========================================
// ACTIVITIES & TIMELINE
// ==========================================
router.get("/activities", authMiddleware, getLeadActivities);
router.post("/activities", authMiddleware, createActivity);
router.get("/leads/:leadId/activities", authMiddleware, getLeadActivities);
router.post("/leads/:leadId/activities", authMiddleware, createActivity);
router.put("/activities/:id/pin", authMiddleware, togglePinActivity);
router.put("/activities/:id/complete", authMiddleware, completeTask);
router.get("/activities/overdue", authMiddleware, getOverdueTasks);

// ==========================================
// TELEPHONY (TWILIO CLICK-TO-CALL)
// ==========================================
router.get("/telephony/status", authMiddleware, getTelephonyStatus);
router.post("/telephony/call", authMiddleware, initiateCall);

// ==========================================
// DEAL MILESTONES
// ==========================================
router.get("/deals/:dealId/milestones", authMiddleware, getDealMilestones);
router.post("/deals/milestones", authMiddleware, createDealMilestone);
router.put("/deals/milestones/:id/toggle", authMiddleware, toggleDealMilestone);

// ==========================================
// DEAL OWNERS (commission splits)
// ==========================================
router.get("/deals/:dealId/owners", authMiddleware, getDealOwners);
router.put("/deals/:dealId/owners", authMiddleware, updateDealOwners);

// ==========================================
// WORKSPACE SETTINGS (admin-only writes)
// ==========================================
router.get("/workspace/settings/:key", authMiddleware, getWorkspaceSetting);
router.put("/workspace/settings/:key", authMiddleware, updateWorkspaceSetting);

// ==========================================
// COACHING NOTES (MANAGER → REP)
// ==========================================
router.get("/coaching-notes", authMiddleware, getCoachingNotes);
router.get("/coaching-notes/authored", authMiddleware, getAuthoredCoachingNotes);
router.post("/coaching-notes", authMiddleware, createCoachingNote);
router.patch("/coaching-notes/:id/read", authMiddleware, markCoachingNoteRead);

// ==========================================
// DEDICATED HANDOFF MESSAGES (INTERNAL CHAT)
// ==========================================
router.get("/handoff-messages", authMiddleware, getHandoffMessages);
router.post("/handoff-messages", authMiddleware, sendHandoffMessage);
router.put("/handoff-messages/:id", authMiddleware, updateHandoffMessage);
router.delete("/handoff-messages/:id", authMiddleware, deleteHandoffMessage);

// ==========================================
// DASHBOARD EXTRAS
// ==========================================
router.get("/dashboard/stale-deals", authMiddleware, getStaleDeal);
router.get("/dashboard/quote-expiry", authMiddleware, getQuoteExpiry);
router.get("/dashboard/top-accounts", authMiddleware, getTopAccounts);
router.get("/dashboard/customer-birthdays", authMiddleware, getCustomerBirthdays);
router.get("/dashboard/win-celebrations", authMiddleware, getWinCelebrations);

// ==========================================
// PHASE 5: CAMPAIGNS & ATTRIBUTION
// ==========================================
router.get("/campaigns", authMiddleware, getCampaigns);
router.get("/campaigns/export", authMiddleware, exportCampaigns);
router.get("/campaigns/send-mode", authMiddleware, getCampaignSendModeHandler);
router.patch("/campaigns/send-mode", authMiddleware, requireAdminOrManager, updateCampaignSendModeHandler);
router.get("/campaigns/:id/leads/export", authMiddleware, exportCampaignLeads);
router.get("/campaigns/:id/timeseries", authMiddleware, getCampaignTimeseries);
router.get("/campaigns/:id", authMiddleware, getCampaignById);
router.post("/campaigns", authMiddleware, createCampaign);
router.patch("/campaigns/:id", authMiddleware, updateCampaign);
router.delete("/campaigns/:id", authMiddleware, deleteCampaign);
router.post("/campaigns/:id/ads", authMiddleware, createCampaignAd);
router.patch("/campaigns/:id/ads/:adId", authMiddleware, updateCampaignAd);
router.delete("/campaigns/:id/ads/:adId", authMiddleware, deleteCampaignAd);
router.get("/campaigns/:id/leads", authMiddleware, getCampaignLeads);
router.get("/campaigns/:id/opportunities", authMiddleware, getCampaignOpportunities);
router.get("/campaigns/:id/performance", authMiddleware, getCampaignPerformanceReport);

// Campaign Offers & Storefront Configuration
router.get("/campaigns/:id/offers", authMiddleware, getCampaignOfferConfigHandler);
router.put("/campaigns/:id/offers", authMiddleware, requireAdminOrManager, updateCampaignOfferConfigHandler);

// Campaign Messages & Email Execution
router.get("/campaigns/:id/messages/config", authMiddleware, requireAdminOrManager, getCampaignMessageConfigHandler);
router.get("/campaigns/:id/messages", authMiddleware, requireAdminOrManager, getCampaignMessages);
router.post("/campaigns/:id/messages", authMiddleware, requireAdminOrManager, createCampaignMessage);
router.post("/campaigns/:id/messages/preview-audience", authMiddleware, requireAdminOrManager, previewAudience);
const campaignAssetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 }
});
router.get("/storefront/default-hero", authMiddleware, getStorefrontDefaultHeroHandler);
router.put("/storefront/default-hero", authMiddleware, requireAdminOrManager, updateStorefrontDefaultHeroHandler);
router.post(
  "/storefront/upload-hero-media",
  authMiddleware,
  requireAdminOrManager,
  campaignAssetUpload.single("file"),
  uploadCampaignAsset
);
router.post(
  "/campaigns/:id/messages/upload-asset",
  authMiddleware,
  requireAdminOrManager,
  campaignAssetUpload.single("file"),
  uploadCampaignAsset
);
router.post(
  "/campaigns/:id/messages/send-test",
  authMiddleware,
  requireAdminOrManager,
  sendTestCampaignEmail
);
router.post(
  "/campaigns/:id/messages/generate-poster",
  authMiddleware,
  requireAdminOrManager,
  generateCampaignPosterHandler
);
router.get("/campaigns/:id/messages/whatsapp-templates", authMiddleware, requireAdminOrManager, getWhatsAppTemplatesHandler);
router.get("/campaigns/:id/messages/:messageId", authMiddleware, requireAdminOrManager, getCampaignMessageById);
router.get("/campaigns/:id/messages/:messageId/stats", authMiddleware, requireAdminOrManager, getCampaignMessageStatsHandler);
router.patch("/campaigns/:id/messages/:messageId", authMiddleware, requireAdminOrManager, updateCampaignMessage);
router.delete("/campaigns/:id/messages/:messageId", authMiddleware, requireAdminOrManager, deleteCampaignMessage);
router.post("/campaigns/:id/messages/:messageId/preview-audience", authMiddleware, requireAdminOrManager, previewAudience);
router.post("/campaigns/:id/messages/:messageId/send", authMiddleware, requireAdminOrManager, sendCampaignMessage);
router.post("/campaigns/:id/messages/:messageId/resume", authMiddleware, requireAdminOrManager, resumeCampaignMessage);
router.get("/campaigns/:id/messages/:messageId/recipients", authMiddleware, requireAdminOrManager, getCampaignMessageRecipients);
router.post("/campaigns/:id/messages/:messageId/pause", authMiddleware, requireAdminOrManager, pauseCampaignMessageHandler);
router.post("/campaigns/:id/messages/:messageId/cancel", authMiddleware, requireAdminOrManager, cancelCampaignMessageHandler);
router.post("/campaigns/:id/messages/:messageId/unschedule", authMiddleware, requireAdminOrManager, unscheduleCampaignMessageHandler);

router.get("/leads/:id/attribution", authMiddleware, getLeadAttribution);
router.get("/leads/:id/attribution-history", authMiddleware, getLeadAttributionHistory);
router.post("/leads/:id/attribution", authMiddleware, recordManualTouch);

router.get("/lead-sources/taxonomy", authMiddleware, getAttributionTaxonomy);
router.get("/analytics/lead-sources", authMiddleware, getLeadSourceAnalytics);
router.get("/analytics/campaigns", authMiddleware, getCampaignsAnalytics);

// ==========================================
// SUPPORT & MAINTENANCE
// ==========================================
router.post("/support-tickets", authMiddleware, createSupportTicket);
router.get("/support-tickets", authMiddleware, listSupportTickets);
router.get("/support-tickets/:id", authMiddleware, getSupportTicketById);
router.put("/support-tickets/:id", authMiddleware, updateSupportTicket);

// ==========================================
// FIELD SERVICE / WORK ORDERS
// ==========================================
router.get("/work-orders", authMiddleware, getWorkOrders);
router.post("/work-orders", authMiddleware, requireWorkOrderManager, createWorkOrder);
router.get("/work-orders/:id", authMiddleware, getWorkOrderById);
router.put("/work-orders/:id", authMiddleware, requireWorkOrderManager, updateWorkOrder);
router.get("/work-orders/:id/appointments", authMiddleware, getWorkOrderAppointments);
router.post("/work-orders/:id/appointments", authMiddleware, createWorkOrderAppointment);
router.put("/work-orders/:id/appointments/:appointmentId", authMiddleware, updateWorkOrderAppointment);
router.post("/work-orders/:id/line-items", authMiddleware, requireWorkOrderManager, createWorkOrderLineItem);
router.delete("/work-orders/:id/line-items/:lineItemId", authMiddleware, requireWorkOrderManager, deleteWorkOrderLineItem);
router.get("/work-orders/:id/notifications", authMiddleware, getWorkOrderNotifications);
router.post("/work-orders/:id/notifications/:notificationId/resend", authMiddleware, requireWorkOrderManager, resendWorkOrderNotificationEndpoint);
router.get("/work-orders/:id/feedback", authMiddleware, getWorkOrderFeedbacks);
router.post("/work-orders/:id/create-invoice", authMiddleware, requireWorkOrderManager, createDraftInvoiceFromWorkOrder);

// ==========================================
// SERVICE RESOURCES
// ==========================================
router.get("/service-resources", authMiddleware, getServiceResources);
router.post("/service-resources", authMiddleware, createServiceResource);
router.put("/service-resources/:id", authMiddleware, updateServiceResource);
router.get("/service-resources/available-users", authMiddleware, getAvailableUsersForResource);
router.get("/service-resources/:id/absences", authMiddleware, getResourceAbsences);
router.post("/service-resources/:id/absences", authMiddleware, createResourceAbsence);
router.delete("/service-resources/:id/absences/:absenceId", authMiddleware, deleteResourceAbsence);

// Technician Recommendation
router.get("/work-orders/:id/recommended-technicians", authMiddleware, getRecommendedTechnicians);

// ==========================================
// VERCEL SERVERLESS CRON JOBS
// ==========================================
import { runHourlyCron, runDailyCron } from "../controllers/cronController";
router.get("/cron/hourly", runHourlyCron);
router.post("/cron/hourly", runHourlyCron);
router.get("/cron/daily", runDailyCron);
router.post("/cron/daily", runDailyCron);

// ==========================================
// SITE INSPECTIONS
// ==========================================
import {
  getMasterData,
  getSiteManagers,
  createSiteBase,
  updateSiteBase,
  listSiteFacilities,
  createSiteFacility,
  updateSiteFacility,
  deleteSiteFacility,
  listSiteInspections,
  getSiteInspectionById,
  saveSiteInspectionDraft,
  checkCompleteness,
  submitSiteInspection,
  reviewSiteInspection,
  saveHseReviewHandler,
  reassignSiteInspection,
  uploadSiteAttachments,
  presignAttachmentUpload,
  completeAttachmentUpload,
  updateAttachmentMetadata,
  deleteAttachment,
  getAttachmentFile,
  getLeadSiteInspection,
  requestLeadSiteInspectionEndpoint,
  uploadAttachments,
  getSiteInspectionSettings,
  updateSiteInspectionSettings,
  listSiteHolidays,
  createSiteHoliday,
  updateSiteHoliday,
  deleteSiteHoliday,
  listInspectorProfiles,
  getInspectorProfile,
  updateInspectorProfile,
  listSiteInspectionAuditLogs,
  bulkAssignSiteInspectionsEndpoint,
  acceptInspectionHandler,
  declineInspectionHandler,
  scheduleInspectionVisitHandler,
  startInspectionVisitHandler,
  requestMoreTimeHandler,
  reviewMoreTimeHandler,
  markWaitingOnClientHandler,
  resumeFromWaitingOnClientHandler,
  overrideDueDateHandler,
  getAutomationHealthHandler,
  optimizeSiteInspectionRouteHandler,
  updateSiteInspectionLocationHandler,
  cancelInspectionEndpoint,
} from "../controllers/siteInspectionController";

router.get("/site-inspections/master", authMiddleware, getMasterData);
router.get("/site-inspections/site-managers", authMiddleware, requireInspectionApprover, getSiteManagers);

// Phase 2 Settings, Holidays, Profiles, and Audit Logs
router.get("/company-holidays", authMiddleware, listSiteHolidays);
router.post("/company-holidays", authMiddleware, createSiteHoliday);
router.delete("/company-holidays/:id", authMiddleware, deleteSiteHoliday);
router.get("/site-inspections/settings", authMiddleware, getSiteInspectionSettings);
router.put("/site-inspections/settings", authMiddleware, updateSiteInspectionSettings);
router.get("/site-inspections/holidays", authMiddleware, listSiteHolidays);
router.post("/site-inspections/holidays", authMiddleware, createSiteHoliday);
router.put("/site-inspections/holidays/:id", authMiddleware, updateSiteHoliday);
router.delete("/site-inspections/holidays/:id", authMiddleware, deleteSiteHoliday);
router.get("/site-inspections/inspectors", authMiddleware, listInspectorProfiles);
router.get("/site-inspections/inspectors/:userId/profile", authMiddleware, getInspectorProfile);
router.put("/site-inspections/inspectors/:userId/profile", authMiddleware, updateInspectorProfile);
router.put("/site-inspections/inspectors/:userId", authMiddleware, updateInspectorProfile);
router.get("/site-inspections/audit-logs", authMiddleware, listSiteInspectionAuditLogs);
router.post("/site-inspections/bulk-assign", authMiddleware, bulkAssignSiteInspectionsEndpoint);

router.post("/site-bases", authMiddleware, requireInspectionApprover, createSiteBase);
router.put("/site-bases/:id", authMiddleware, requireInspectionApprover, updateSiteBase);

router.get("/site-facilities", authMiddleware, listSiteFacilities);
router.post("/site-facilities", authMiddleware, requireInspectionApprover, createSiteFacility);
router.put("/site-facilities/:id", authMiddleware, requireInspectionApprover, updateSiteFacility);
router.delete("/site-facilities/:id", authMiddleware, requireInspectionApprover, deleteSiteFacility);

router.get("/site-inspections", authMiddleware, listSiteInspections);
router.post("/site-inspections/optimize-route", authMiddleware, optimizeSiteInspectionRouteHandler);
router.patch("/site-inspections/:id/location", authMiddleware, updateSiteInspectionLocationHandler);
router.post("/site-inspections/:id/location", authMiddleware, updateSiteInspectionLocationHandler);
router.get("/site-inspections/:id", authMiddleware, getSiteInspectionById);
router.put("/site-inspections/:id", authMiddleware, saveSiteInspectionDraft);
router.get("/site-inspections/:id/completeness", authMiddleware, checkCompleteness);
router.post("/site-inspections/:id/submit", authMiddleware, submitSiteInspection);
router.post("/site-inspections/:id/review", authMiddleware, reviewSiteInspection);
router.put("/site-inspections/:id/hse-review", authMiddleware, requireInspectionApprover, saveHseReviewHandler);
router.post("/site-inspections/:id/reassign", authMiddleware, reassignSiteInspection);
router.post("/site-inspections/:id/cancel", authMiddleware, cancelInspectionEndpoint);
router.delete("/site-inspections/:id", authMiddleware, cancelInspectionEndpoint);

// Stage B Inspector State Machine & Timelines
router.post("/site-inspections/:id/accept", authMiddleware, acceptInspectionHandler);
router.post("/site-inspections/:id/decline", authMiddleware, declineInspectionHandler);
router.post("/site-inspections/:id/schedule", authMiddleware, scheduleInspectionVisitHandler);
router.post("/site-inspections/:id/start-visit", authMiddleware, startInspectionVisitHandler);
router.post("/site-inspections/:id/request-more-time", authMiddleware, requestMoreTimeHandler);
router.post("/site-inspections/:id/review-more-time", authMiddleware, reviewMoreTimeHandler);
router.post("/site-inspections/:id/waiting-on-client", authMiddleware, markWaitingOnClientHandler);
router.post("/site-inspections/:id/resume", authMiddleware, resumeFromWaitingOnClientHandler);
router.post("/site-inspections/:id/override-due-date", authMiddleware, overrideDueDateHandler);
router.get("/site-inspections/automation/health", getAutomationHealthHandler);

router.post("/site-inspections/:id/attachments/presign", authMiddleware, presignAttachmentUpload);
router.post("/site-inspections/:id/attachments/complete", authMiddleware, completeAttachmentUpload);
router.post("/site-inspections/:id/attachments", authMiddleware, uploadAttachments.array("files", 10), uploadSiteAttachments);
router.patch("/site-inspections/:id/attachments/:attId", authMiddleware, updateAttachmentMetadata);
router.delete("/site-inspections/:id/attachments/:attId", authMiddleware, deleteAttachment);
router.get("/site-inspections/:id/attachments/:attId/file", authMiddleware, getAttachmentFile);

router.get("/leads/:leadId/site-inspection", authMiddleware, getLeadSiteInspection);
router.post("/leads/:leadId/site-inspection/request", authMiddleware, requestLeadSiteInspectionEndpoint);

// ==========================================
// LEAD INTENT FILTER & HELD EMAILS
// ==========================================
import {
  getHeldEmails,
  promoteHeldEmail,
  rejectHeldEmail,
  getFilterStats,
  getShadowLogs,
  getSenderRules,
  createSenderRule,
  deleteSenderRule,
} from "../controllers/leadFilterController";

router.get("/lead-filter/held", authMiddleware, requireAdminOrManager, getHeldEmails);
router.post("/lead-filter/held/:id/promote", authMiddleware, requireAdminOrManager, promoteHeldEmail);
router.post("/lead-filter/held/:id/reject", authMiddleware, requireAdminOrManager, rejectHeldEmail);
router.get("/lead-filter/stats", authMiddleware, requireAdminOrManager, getFilterStats);
router.get("/lead-filter/shadow-logs", authMiddleware, requireAdminOrManager, getShadowLogs);
router.get("/lead-filter/sender-rules", authMiddleware, requireAdminOrManager, getSenderRules);
router.post("/lead-filter/sender-rules", authMiddleware, requireAdminOrManager, createSenderRule);
router.delete("/lead-filter/sender-rules/:id", authMiddleware, requireAdminOrManager, deleteSenderRule);

// ==========================================
// SYSTEM MODULES & MULTI-ROLE / "ACT AS" CONFIG
// ==========================================
import {
  getSystemModules,
  updateSystemModules,
  getRolesConfig,
  updateRolesConfig,
  updateUserAdditionalRoles,
} from "../controllers/systemAccessController";

router.get("/system/modules", authMiddleware, getSystemModules);
router.put("/system/modules", authMiddleware, requireAdmin, updateSystemModules);
router.get("/system/roles-config", authMiddleware, requireAdmin, getRolesConfig);
router.put("/system/roles-config", authMiddleware, requireAdmin, updateRolesConfig);
router.put("/system/users/:userId/additional-roles", authMiddleware, requireAdmin, updateUserAdditionalRoles);

export default router;

