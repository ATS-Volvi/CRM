import "dotenv/config";
import dns from "dns";
dns.setDefaultResultOrder("ipv4first");
import { createServer } from "./server";
import { Database, sequelize } from "@nexus-crm/database";
import { checkOverdueTasks } from "./src/services/notificationService";
import { processScheduledEmails, processQuoteFollowUps } from "./src/services/emailService";

const PORT = parseInt(process.env.PORT || "5506", 10);

const app = createServer();

// Start HTTP server immediately so cloud platforms (Render, Railway, etc.) detect open port right away without port scan timeouts
const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`[STARTUP] Nexus CRM backend successfully listening on 0.0.0.0:${PORT}`);
});

server.on("error", (err: any) => {
  console.error(`[STARTUP ERROR] Server failed to bind to port ${PORT}:`, err);
  process.exit(1);
});

const startServer = async () => {
  try {
    await Database.createConnection();
    // Models are synced via Sequelize migrations. Safely sync tables if needed.
    if (sequelize.models.WhatsAppLog) {
      await sequelize.models.WhatsAppLog.sync().catch(err => console.error("Failed to sync WhatsAppLog model:", err));
    }
    if (sequelize.models.ServiceResource) {
      await sequelize.models.ServiceResource.sync().catch(err => console.warn("ServiceResource sync warning:", err));
    }
    if (sequelize.models.ResourceAbsence) {
      await sequelize.models.ResourceAbsence.sync().catch(err => console.warn("ResourceAbsence sync warning:", err));
    }
    if (sequelize.models.SiteInspectorProfile) {
      await sequelize.models.SiteInspectorProfile.sync().catch(err => console.warn("SiteInspectorProfile sync warning:", err));
    }
    if (sequelize.models.SiteHoliday) {
      await sequelize.models.SiteHoliday.sync().catch(err => console.warn("SiteHoliday sync warning:", err));
    }
    if (sequelize.models.UserAttendance) {
      await sequelize.models.UserAttendance.sync().catch(err => console.warn("UserAttendance sync warning:", err));
    }
    if (sequelize.models.TeamBreakPolicy) {
      await sequelize.models.TeamBreakPolicy.sync().catch(err => console.warn("TeamBreakPolicy sync warning:", err));
    }
    if (sequelize.models.ProjectSiteLocation) {
      await sequelize.models.ProjectSiteLocation.sync().catch(err => console.warn("ProjectSiteLocation sync warning:", err));
    }
    await sequelize.query('ALTER TABLE "UserAttendances" ADD COLUMN IF NOT EXISTS "currentBreakStart" TIMESTAMP;').catch(() => {});
    await sequelize.query('ALTER TABLE "UserAttendances" ADD COLUMN IF NOT EXISTS "totalBreakMinutes" INTEGER DEFAULT 0;').catch(() => {});
    await sequelize.query('ALTER TABLE "UserAttendances" ADD COLUMN IF NOT EXISTS "netDurationMinutes" INTEGER;').catch(() => {});
    await sequelize.query('ALTER TABLE UserAttendances ADD COLUMN currentBreakStart DATETIME;').catch(() => {});
    await sequelize.query('ALTER TABLE UserAttendances ADD COLUMN totalBreakMinutes INTEGER DEFAULT 0;').catch(() => {});
    await sequelize.query('ALTER TABLE UserAttendances ADD COLUMN netDurationMinutes INTEGER;').catch(() => {});
    await sequelize.query("ALTER TABLE Deals ADD COLUMN originalOwnerId TEXT;").catch(() => {});
    await sequelize.query('ALTER TABLE "Users" ADD COLUMN IF NOT EXISTS "teamType" VARCHAR(255);').catch(() => {});
    await sequelize.query('ALTER TABLE Users ADD COLUMN teamType TEXT;').catch(() => {});
    await sequelize.query('ALTER TABLE "CampaignRecipients" ADD COLUMN IF NOT EXISTS "clickedAt" TIMESTAMP;').catch(() => {});
    await sequelize.query('ALTER TABLE CampaignRecipients ADD COLUMN clickedAt DATETIME;').catch(() => {});

    // Safely ensure FlaggedLeads has all AI Intent Filter columns (SQLite + PostgreSQL idempotent)
    if (sequelize.models.FlaggedLead) {
      try {
        const qi = sequelize.getQueryInterface();
        const existingCols = await qi.describeTable("FlaggedLeads");
        const modelAttrs: any = sequelize.models.FlaggedLead.rawAttributes;
        for (const [colName, attrDef] of Object.entries(modelAttrs)) {
          if (!existingCols[colName]) {
            await qi.addColumn("FlaggedLeads", colName, attrDef as any).catch((e: any) =>
              console.warn(`[STARTUP] FlaggedLeads addColumn(${colName}) warn:`, e?.message)
            );
          }
        }
      } catch (flErr: any) {
        console.warn("[STARTUP] FlaggedLeads column check warn:", flErr?.message);
      }
    }
    console.log("Database connection established successfully.");
    
    // Seed default message templates if not exists
    const { seedDefaultMessageTemplates } = require("./src/services/communicationService");
    await seedDefaultMessageTemplates();

    // Ensure canonical FACE Industrial Services (11 divisions, 51 LI-* items) exist and storefront is curated
    if (process.env.NODE_ENV !== "test") {
      try {
        const { ensureFaceStorefrontCatalogSynced } = require("./src/services/faceCatalogSyncService");
        const syncResult = await ensureFaceStorefrontCatalogSynced();
        if (
          syncResult.priceBookCreated > 0 ||
          syncResult.priceBookNamesFixed > 0 ||
          syncResult.curatedApplied
        ) {
          console.log("[FACE Catalog Sync]", JSON.stringify(syncResult));
        }
      } catch (faceErr: any) {
        console.warn("[STARTUP] FACE catalog sync warning:", faceErr?.message);
      }
    }

    // Recover any campaign sends interrupted during previous server shutdown
    const { recoverStuckCampaignSends, getCampaignWhatsAppConfig } = require("./src/services/campaignMessageService");
    await recoverStuckCampaignSends();

    // Log resolved WhatsApp campaign safety config at WARN level on startup
    const waConfig = getCampaignWhatsAppConfig();
    console.warn(
      `[WhatsApp Campaign Config] DRY_RUN=${waConfig.dryRun} | MAX_RECIPIENTS=${waConfig.maxRecipients} | ALLOWLIST_ACTIVE=${waConfig.allowlistActive} (${waConfig.allowlist.length} numbers) | BATCH_SIZE=${waConfig.batchSize} | BATCH_DELAY_MS=${waConfig.batchDelayMs}`
    );

    // Check and log inbound email webhook security config warning if unconfigured
    const { logInboundAuthStartupWarning } = require("./src/controllers/emailController");
    logInboundAuthStartupWarning();

    // Multi-instance scale guard: set ENABLE_BACKGROUND_SCHEDULERS=false on additional web replicas
    // so periodic jobs only execute on a single designated instance.
    const enableSchedulers = (process.env.ENABLE_BACKGROUND_SCHEDULERS || "true").toLowerCase() !== "false";

    if (enableSchedulers) {
      // Setup simple cron job for checking overdue tasks every hour
      // (Using 1 hour = 3600000 ms)
      const hourlyTimer = setInterval(() => {
        checkOverdueTasks().catch(console.error);
        processScheduledEmails().catch(console.error);
        processQuoteFollowUps().catch(console.error);
      }, 3600000);
      if (hourlyTimer.unref) hourlyTimer.unref();

      // Start Quote Expiry Scheduler
      const { startExpiryScheduler } = require("./src/services/expiryScheduler");
      startExpiryScheduler();
      
      // Start Scheduled Weekly Snapshot Reports
      const { startReportScheduler } = require("./src/services/scheduledReportService");
      startReportScheduler();

      // Start Lead Connector Scheduler
      const { startConnectorScheduler } = require("./src/services/connectorScheduler");
      startConnectorScheduler();

      // Start Temperature Scheduler
      const { startTemperatureScheduler } = require("./src/services/temperatureScheduler");
      startTemperatureScheduler();

      // Start Campaign Message Scheduler
      const { startCampaignMessageScheduler } = require("./src/services/campaignMessageScheduler");
      startCampaignMessageScheduler();

      // Start Site Inspection Stage B Automation Scanner
      const { startAutomationScheduler } = require("./src/services/siteInspectionAutomationScanner");
      startAutomationScheduler();

      // Start Work Order Notification Poller Scheduler (60s)
      const { startWorkOrderNotificationScheduler, validateWorkOrderNotificationConfigOnStartup } = require("./src/services/workOrderNotificationService");
      validateWorkOrderNotificationConfigOnStartup();
      startWorkOrderNotificationScheduler();

      // Start WhatsApp Abandoned Intake Auto-Nudge & Escalation Scheduler (5m)
      const { startWhatsAppIntakeScheduler } = require("./src/services/whatsappIntakeGateService");
      startWhatsAppIntakeScheduler();

      // Start Automatic Gmail Inbox Poller (2m) for connected Gmail accounts
      const { startGmailAutoSyncScheduler } = require("./src/controllers/gmailController");
      startGmailAutoSyncScheduler();
    } else {
      console.log("[STARTUP] Background schedulers disabled on this replica (ENABLE_BACKGROUND_SCHEDULERS=false).");
    }
  } catch (error) {
    console.error("Failed during background startup tasks:", error);
  }
};

// Graceful shutdown for zero-downtime cloud deploys (Render / Docker / K8s)
const gracefulShutdown = (signal: string) => {
  console.log(`[SHUTDOWN] Received ${signal}. Closing HTTP server and database connections...`);
  server.close(async () => {
    try {
      await sequelize.close();
      console.log("[SHUTDOWN] Clean shutdown complete.");
      process.exit(0);
    } catch (err) {
      console.error("[SHUTDOWN] Error closing DB:", err);
      process.exit(1);
    }
  });
  setTimeout(() => {
    console.warn("[SHUTDOWN] Forced exit after 10s timeout.");
    process.exit(1);
  }, 10000).unref();
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));

startServer();
