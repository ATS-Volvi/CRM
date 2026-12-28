import request from "supertest";
import { createServer } from "../../server";
import { sequelize } from "@nexus-crm/database";
import { resolveDeliveryChannel } from "../../src/services/quoteDeliveryService";
import * as emailService from "../../src/services/emailService";
import * as whatsappService from "../../src/services/whatsappService";
import jwt from "jsonwebtoken";

describe("Phase 2: Quote Delivery System — Full Hierarchy & Delivery History", () => {
  let app: any;
  let authToken: string;
  let adminUserId = "00000000-0000-0000-0000-000000000000";

  beforeAll(async () => {
    app = createServer();

    authToken = jwt.sign(
      { id: adminUserId, email: "admin@nexus.com", role: "admin" },
      process.env.JWT_SECRET || "default_secret"
    );
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. PURE RESOLUTION HIERARCHY TESTS
  // ─────────────────────────────────────────────────────────────────────────────
  describe("1. Full Documented Email-First Hierarchy in resolveDeliveryChannel", () => {
    it("Tier 1: Email verified vs unverified standard channel resolution", () => {
      // Verified Email
      const r1 = resolveDeliveryChannel(
        { email: "user@client.com", phone: "+966501111111", emailVerified: true },
        "EMAIL"
      );
      expect(r1.channel).toBe("EMAIL");
      expect(r1.reason).toBe("Email: verified customer email (standard quotation communication channel)");

      // Unverified Email
      const r2 = resolveDeliveryChannel(
        { email: "user@client.com", phone: "+966501111111", emailVerified: false },
        "EMAIL"
      );
      expect(r2.channel).toBe("EMAIL");
      expect(r2.reason).toBe("Email: extracted customer email (standard quotation communication channel)");

      // Even if WHATSAPP is requested, valid email enforces EMAIL per company quotation policy
      const r3 = resolveDeliveryChannel(
        { email: "user@client.com", phone: "+966501111111", whatsappVerified: true },
        "WHATSAPP"
      );
      expect(r3.channel).toBe("EMAIL");
      expect(r3.reason).toContain("standard quotation communication channel");
    });

    it("Tier 2: Preferred communication channel still routes quotes through EMAIL", () => {
      const rWa = resolveDeliveryChannel({
        email: "salman@client.com",
        whatsappNumber: "+966502222222",
        preferredCommunicationChannel: "WHATSAPP",
        whatsappVerified: true
      });
      expect(rWa.channel).toBe("EMAIL");
      expect(rWa.recipient).toBe("salman@client.com");
      expect(rWa.reason).toBe("Email: extracted customer email (standard quotation communication channel)");

      const rEm = resolveDeliveryChannel({
        email: "salman@client.com",
        phone: "+966502222222",
        preferredCommunicationChannel: "EMAIL",
        emailVerified: true
      });
      expect(rEm.channel).toBe("EMAIL");
      expect(rEm.recipient).toBe("salman@client.com");
      expect(rEm.reason).toBe("Email: verified customer email (standard quotation communication channel)");
    });

    it("Tier 3: Unverified preference keeps email standard channel when email is valid", () => {
      const rWa = resolveDeliveryChannel({
        email: "salman@client.com",
        whatsappNumber: "+966502222222",
        preferredCommunicationChannel: "WHATSAPP",
        whatsappVerified: false
      });
      expect(rWa.channel).toBe("EMAIL");
      expect(rWa.recipient).toBe("salman@client.com");
      expect(rWa.reason).toBe("Email: extracted customer email (standard quotation communication channel)");

      const rEm = resolveDeliveryChannel({
        email: "salman@client.com",
        phone: "+966502222222",
        preferredCommunicationChannel: "EMAIL",
        emailVerified: false
      });
      expect(rEm.channel).toBe("EMAIL");
      expect(rEm.recipient).toBe("salman@client.com");
      expect(rEm.reason).toBe("Email: extracted customer email (standard quotation communication channel)");
    });

    it("Tier 4: Lead's Original Intake Channel resolves to EMAIL when valid email exists", () => {
      const rWeb = resolveDeliveryChannel(
        {
          email: "webinquiry@client.com",
          phone: "+966503333333",
          preferredCommunicationChannel: "UNSPECIFIED"
        },
        null,
        { source: "Website Form", sourceChannel: "Website" }
      );
      expect(rWeb.channel).toBe("EMAIL");
      expect(rWeb.recipient).toBe("webinquiry@client.com");
      expect(rWeb.reason).toBe("Email: extracted customer email (standard quotation communication channel)");

      const rWaLead = resolveDeliveryChannel(
        {
          email: "inquiry@client.com",
          phone: "+966503333333",
          preferredCommunicationChannel: "UNSPECIFIED"
        },
        null,
        { source: "WhatsApp Inbound", sourceChannel: "WhatsApp" }
      );
      expect(rWaLead.channel).toBe("EMAIL");
      expect(rWaLead.recipient).toBe("inquiry@client.com");
      expect(rWaLead.reason).toBe("Email: extracted customer email (standard quotation communication channel)");
    });

    it("Tier 5: Final Fallback returns EMAIL if email exists, or null requiring email if only phone exists", () => {
      const rEmail = resolveDeliveryChannel({
        email: "fallback@client.com",
        phone: "+966504444444",
        preferredCommunicationChannel: "UNSPECIFIED"
      });
      expect(rEmail.channel).toBe("EMAIL");
      expect(rEmail.recipient).toBe("fallback@client.com");
      expect(rEmail.reason).toBe("Email: extracted customer email (standard quotation communication channel)");

      const rPhone = resolveDeliveryChannel({
        email: null,
        phone: "+966504444444",
        preferredCommunicationChannel: "UNSPECIFIED"
      });
      expect(rPhone.channel).toBeNull();
      expect(rPhone.recipient).toBeNull();
      expect(rPhone.reason).toContain("must go through email");
    });
  });

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. REAL SEND & APPEND-ONLY DELIVERY HISTORY MODEL
  // ─────────────────────────────────────────────────────────────────────────────
  describe("2. QuoteDelivery History Event Log via API", () => {
    let leadId: string;
    let accountId: string;
    let contactId: string;
    let dealId: string;
    let quoteId: string;

    beforeEach(async () => {
      jest.spyOn(emailService, "sendEmail").mockResolvedValue({ id: "mailgun_test_msg_999" } as any);
      jest.spyOn(whatsappService, "sendWhatsAppMessage").mockResolvedValue({
        success: true,
        messageId: "twilio_wa_msg_888"
      } as any);

      // Create test Lead
      const lead = await sequelize.models.Lead.create({
        id: require("crypto").randomUUID(),
        firstName: "Tariq",
        lastName: "Al-Harbi",
        company: "Al-Harbi Construction",
        email: "tariq@alharbi.com",
        phone: "+966505555555",
        status: "Converted",
        preferredCommunicationChannel: "EMAIL",
        source: "Website",
        sourceChannel: "Website"
      });
      leadId = (lead as any).id;

      // Create Account & Contact
      const account = await sequelize.models.Account.create({
        id: require("crypto").randomUUID(),
        name: "Al-Harbi Construction",
        email: "tariq@alharbi.com",
        phone: "+966505555555"
      });
      accountId = (account as any).id;

      const contact = await sequelize.models.Contact.create({
        id: require("crypto").randomUUID(),
        accountId,
        firstName: "Tariq",
        lastName: "Al-Harbi",
        email: "tariq@alharbi.com",
        phone: "+966505555555",
        whatsappNumber: "+966505555555",
        preferredCommunicationChannel: "EMAIL",
        emailVerified: true,
        whatsappVerified: true
      });
      contactId = (contact as any).id;

      // Create Deal
      const deal = await sequelize.models.Deal.create({
        id: require("crypto").randomUUID(),
        name: "Commercial Tower Fitting",
        accountId,
        leadId,
        ownerId: adminUserId,
        amount: 250000
      });
      dealId = (deal as any).id;

      // Associate Contact to Deal
      await sequelize.models.DealContact.create({
        id: require("crypto").randomUUID(),
        dealId,
        contactId,
        isPrimary: true
      });

      // Create Quote
      const quote = await sequelize.models.Quote.create({
        id: require("crypto").randomUUID(),
        dealId,
        status: "Approved",
        totalAmount: 250000,
        quoteNumber: "QT-2026-9001",
        version: 1
      });
      quoteId = (quote as any).id;
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("should create a QuoteDelivery row with status 'SENT' upon sending a quote", async () => {
      const sendRes = await request(app)
        .post(`/api/v1/quotes/${quoteId}/send`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ channel: "EMAIL" });

      expect(sendRes.status).toBe(200);
      expect(sendRes.body.success).toBe(true);

      // Verify QuoteDelivery row was inserted
      const deliveries = await sequelize.models.QuoteDelivery.findAll({
        where: { quoteId },
        order: [["occurredAt", "ASC"]]
      });

      expect(deliveries.length).toBe(1);
      expect((deliveries[0] as any).status).toBe("SENT");
      expect((deliveries[0] as any).channel).toBe("EMAIL");
      expect((deliveries[0] as any).recipient).toBe("tariq@alharbi.com");
      expect((deliveries[0] as any).providerMessageId).toBe("mailgun_test_msg_999");
    });

    it("should append a 'VIEWED' QuoteDelivery row when public quote is opened", async () => {
      // 1. Send first
      await request(app)
        .post(`/api/v1/quotes/${quoteId}/send`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ channel: "EMAIL" });

      // 2. Client opens public quote (unauthenticated public link)
      const viewRes = await request(app)
        .get(`/api/v1/quotes/${quoteId}/public`);

      expect(viewRes.status).toBe(200);
      expect(viewRes.body.status).toBe("Viewed");

      // Verify QuoteDelivery history now has 2 distinct rows: SENT and VIEWED
      const deliveries = await sequelize.models.QuoteDelivery.findAll({
        where: { quoteId },
        order: [["occurredAt", "ASC"]]
      });

      expect(deliveries.length).toBe(2);
      expect((deliveries[0] as any).status).toBe("SENT");
      expect((deliveries[1] as any).status).toBe("VIEWED");
      expect((deliveries[1] as any).notes).toContain("viewed online");
    });

    it("should append delivery webhook events (DELIVERED, BOUNCED) and retrieve via GET /quotes/:id/deliveries", async () => {
      // 1. Initial Send
      await request(app)
        .post(`/api/v1/quotes/${quoteId}/send`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({ channel: "EMAIL" });

      // 2. Delivery Webhook
      const delivRes = await request(app)
        .post(`/api/v1/quotes/${quoteId}/delivery-status`)
        .set("Authorization", `Bearer ${authToken}`)
        .send({
          status: "DELIVERED",
          channel: "EMAIL",
          recipient: "tariq@alharbi.com",
          providerMessageId: "mailgun_test_msg_999",
          notes: "Delivered to recipient mail server (250 OK)"
        });
      expect(delivRes.status).toBe(201);

      // 3. Client View
      await request(app).get(`/api/v1/quotes/${quoteId}/public`);

      // 4. Retrieve complete delivery history timeline
      const timelineRes = await request(app)
        .get(`/api/v1/quotes/${quoteId}/deliveries`)
        .set("Authorization", `Bearer ${authToken}`);

      expect(timelineRes.status).toBe(200);
      expect(Array.isArray(timelineRes.body)).toBe(true);
      expect(timelineRes.body.length).toBe(3);

      const statuses = timelineRes.body.map((d: any) => d.status);
      expect(statuses).toEqual(["SENT", "DELIVERED", "VIEWED"]);
    });
  });
});
