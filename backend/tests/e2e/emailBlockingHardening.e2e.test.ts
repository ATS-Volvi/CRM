import request from "supertest";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { createServer } from "../../server";
import { sequelize } from "@nexus-crm/database";

const app = createServer();

describe("E2E: Email Blocking, Suppression & Webhook Auth Hardening", () => {
  let adminToken: string;

  beforeAll(async () => {
    process.env.INBOUND_EMAIL_SECRET = "hardening_inbound_secret";
    process.env.INTENT_FILTER_MODE = "enforce";

    const { _setIntentHandler } = require("../../src/lead-security-layer/intentFilter/intentClassifier");
    _setIntentHandler(async () => ({
      label: "new_enquiry",
      leadScore: 85,
      confidence: "high",
      language: "en",
      reason: "Valid commercial enquiry",
    }));

    const { _setModerationHandler } = require("../../src/lead-security-layer/aiModeration");
    _setModerationHandler(async () => ({ flagged: false, category: "none" }));

    let admin = (await sequelize.models.User.findOne({ where: { email: "admin@nexus.com" } })) as any;
    if (!admin) {
      admin = await sequelize.models.User.create({
        id: crypto.randomUUID(),
        name: "Admin User",
        email: "admin@nexus.com",
        password: "hashedpassword",
        role: "admin",
      });
    }
    adminToken = jwt.sign(
      { id: admin.id, email: admin.email, role: admin.role },
      process.env.JWT_SECRET || "default_secret"
    );
  });

  it("1. Rejects unauthenticated /emails/inbound even with Mailgun-shaped sender/body-plain fields (401)", async () => {
    const res = await request(app)
      .post("/api/v1/emails/inbound")
      .send({
        sender: `spoof_${Date.now()}@attacker.example`,
        recipient: "sales@nexus.com",
        subject: "Spoofed Mailgun payload",
        "body-plain": "Please send a quote for 50 cabins.",
      });

    expect(res.status).toBe(401);
    expect(res.body.error).toContain("Unauthorized");
  });

  it("2. Blocks SenderRule-blocklisted sender on /emails/inbound even when an open Lead exists", async () => {
    const email = `open_blocked_${Date.now()}@spamdomain.example`;
    const openLead = (await sequelize.models.Lead.create({
      id: crypto.randomUUID(),
      firstName: "Open",
      lastName: "Lead",
      email,
      status: "NEW",
      source: "Website",
    })) as any;

    await sequelize.models.SenderRule.create({
      id: crypto.randomUUID(),
      type: "block",
      matchType: "email",
      value: email,
      note: "Blocked after opening lead",
    });

    const beforeActCount = await sequelize.models.Activity.count({ where: { leadId: openLead.id } });

    const res = await request(app)
      .post(`/api/v1/emails/inbound?auth_token=${process.env.INBOUND_EMAIL_SECRET}`)
      .send({
        from: `Open Lead <${email}>`,
        to: "sales@nexus.com",
        subject: "Follow-up from blocked sender",
        text: "Following up on my earlier request for a quote.",
      });

    expect(res.status).toBe(202);
    expect(res.body.action).toBe("ARCHIVE");

    const afterActCount = await sequelize.models.Activity.count({ where: { leadId: openLead.id } });
    expect(afterActCount).toBe(beforeActCount);
  });

  it("3. Holds public form submissions from SenderRule-blocklisted domains on /public/leads (202)", async () => {
    const blockedDomain = `blocked-${Date.now()}.example`;
    await sequelize.models.SenderRule.create({
      id: crypto.randomUUID(),
      type: "block",
      matchType: "domain",
      value: blockedDomain,
      note: "Domain spam block",
    });

    const senderEmail = `user@${blockedDomain}`;
    const res = await request(app)
      .post("/api/v1/public/leads")
      .send({
        firstName: "Blocked",
        lastName: "Domain",
        email: senderEmail,
        company: "Blocked Co",
        message: "Need industrial equipment quote",
        source: "Website",
      });

    expect(res.status).toBe(202);
    expect(res.body.status).toBe("held_for_review");
    const createdLead = await sequelize.models.Lead.findOne({ where: { email: senderEmail } });
    expect(createdLead).toBeNull();
  });

  it("4. rejectHeldEmail overrides an existing allow rule when blockSender is true", async () => {
    const email = `flip_allow_${Date.now()}@example.com`;
    await sequelize.models.SenderRule.create({
      id: crypto.randomUUID(),
      type: "allow",
      matchType: "email",
      value: email,
      note: "Initially allowed",
    });

    const held = (await sequelize.models.FlaggedLead.create({
      id: crypto.randomUUID(),
      source: "email",
      channel: "email",
      disposition: "review",
      reason: "Manual quarantine",
      senderEmail: email,
      subject: "Suspicious follow-up",
      payload: { from: email, text: "Suspicious" },
    })) as any;

    const res = await request(app)
      .post(`/api/v1/lead-filter/held/${held.id}/reject`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ blockSender: true });

    expect(res.status).toBe(200);
    const updatedRule = (await sequelize.models.SenderRule.findOne({
      where: { matchType: "email", value: email },
    })) as any;
    expect(updatedRule.type).toBe("block");
  });

  it("5. Blocks 1:1 POST /email-messages when recipient unsubscribed (422)", async () => {
    const email = `unsub_1to1_${Date.now()}@example.com`;
    const lead = (await sequelize.models.Lead.create({
      id: crypto.randomUUID(),
      firstName: "Unsub",
      lastName: "Tester",
      email,
      status: "NEW",
      source: "Website",
    })) as any;

    await request(app).post(`/api/v1/leads/unsubscribe/${lead.id}`);

    const sendRes = await request(app)
      .post("/api/v1/email-messages")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        leadId: lead.id,
        toEmail: email,
        subject: "Should be blocked",
        body: "Attempting 1:1 email after opt-out",
      });

    expect(sendRes.status).toBe(422);
    expect(sendRes.body.error).toContain("Email blocked");
  });

  it("6. Rejects unsigned /webhooks/mailgun when MAILGUN_WEBHOOK_SIGNING_KEY is missing or invalid (401)", async () => {
    const origKey = process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
    delete process.env.MAILGUN_WEBHOOK_SIGNING_KEY;

    try {
      const noKeyRes = await request(app)
        .post("/api/v1/webhooks/mailgun")
        .send({ "event-data": { event: "bounced", recipient: "victim@example.com" } });

      expect(noKeyRes.status).toBe(401);
    } finally {
      if (origKey !== undefined) {
        process.env.MAILGUN_WEBHOOK_SIGNING_KEY = origKey;
      }
    }
  });
});
