import { Router } from "express";
import {
  sendMessage,
  getConversations,
  getMessages,
  verifyWebhook,
  handleIncomingWebhook,
  getHealth,
  getLogs,
  runTestConnection,
  runTestWebhookSimulation,
  resolveLogEntry,
  clearLogHistory,
  handleWhatsAppStatusCallback,
  getWhatsAppIntakeSessions,
  promoteWhatsAppIntakeSession,
  dismissWhatsAppIntakeSession,
  sweepWhatsAppIntakeSessions,
  getAiIntakeSettings,
  updateAiIntakeSettings,
  getWhatsAppTeamNumbers,
  updateWhatsAppTeamNumbers,
  getWhatsAppTeamEmails,
  updateWhatsAppTeamEmails,
} from "../controllers/whatsappController";
import { authMiddleware } from "../middleware/auth";

const router = Router();

// Public Webhooks for Meta WhatsApp Cloud API & Twilio Status Callbacks
router.get("/webhook", verifyWebhook);
router.post("/webhook", handleIncomingWebhook);
router.post("/status-callback", handleWhatsAppStatusCallback);

// Authenticated CRM Endpoints
router.post("/send", authMiddleware, sendMessage);
router.get("/conversations", authMiddleware, getConversations);
router.get("/messages", authMiddleware, getMessages);
router.get("/messages/:targetId", authMiddleware, getMessages);

// WhatsApp AI Intake Queue & Unified Intake Settings Endpoints
router.get("/intake-sessions", authMiddleware, getWhatsAppIntakeSessions);
router.post("/intake-sessions/sweep", authMiddleware, sweepWhatsAppIntakeSessions);
router.post("/intake-sessions/:id/promote", authMiddleware, promoteWhatsAppIntakeSession);
router.post("/intake-sessions/:id/dismiss", authMiddleware, dismissWhatsAppIntakeSession);
router.get("/intake-settings", authMiddleware, getAiIntakeSettings);
router.put("/intake-settings", authMiddleware, updateAiIntakeSettings);
router.get("/team-numbers", authMiddleware, getWhatsAppTeamNumbers);
router.put("/team-numbers", authMiddleware, updateWhatsAppTeamNumbers);
router.get("/team-emails", authMiddleware, getWhatsAppTeamEmails);
router.put("/team-emails", authMiddleware, updateWhatsAppTeamEmails);

// Diagnostics & Error Logging Endpoints
router.get("/health", authMiddleware, getHealth);
router.get("/logs", authMiddleware, getLogs);
router.post("/logs/test-connection", authMiddleware, runTestConnection);
router.post("/logs/test-webhook", authMiddleware, runTestWebhookSimulation);
router.post("/logs/:id/resolve", authMiddleware, resolveLogEntry);
router.delete("/logs", authMiddleware, clearLogHistory);

export default router;
