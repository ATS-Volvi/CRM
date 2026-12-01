import "dotenv/config";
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
    console.log("Database connection established successfully.");
    
    // Seed default message templates if not exists
    const { seedDefaultMessageTemplates } = require("./src/services/communicationService");
    await seedDefaultMessageTemplates();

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

    // Setup simple cron job for checking overdue tasks every hour
    // (Using 1 hour = 3600000 ms)
    setInterval(() => {
      checkOverdueTasks().catch(console.error);
      processScheduledEmails().catch(console.error);
      processQuoteFollowUps().catch(console.error);
    }, 3600000);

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
  } catch (error) {
    console.error("Failed during background startup tasks:", error);
  }
};

startServer();
