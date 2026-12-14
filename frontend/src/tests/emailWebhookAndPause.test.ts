import crypto from "crypto";

const mockModels = {
  Campaign: {
    findByPk: jest.fn()
  },
  CampaignMessage: {
    findOne: jest.fn(),
    findByPk: jest.fn()
  },
  CampaignRecipient: {
    findOne: jest.fn(),
    findAll: jest.fn().mockResolvedValue([]),
    count: jest.fn(),
    update: jest.fn()
  },
  Lead: {
    findOne: jest.fn(),
    findByPk: jest.fn()
  },
  EmailSuppression: {
    findOne: jest.fn().mockResolvedValue(null),
    create: jest.fn()
  },
  Activity: {
    create: jest.fn()
  },
  User: {
    findByPk: jest.fn()
  }
};

jest.mock("@nexus-crm/database", () => ({
  sequelize: {
    models: mockModels
  }
}));

import { sequelize } from "@nexus-crm/database";
import {
  pauseMessage,
  resumeMessageSend
} from "../../../backend/src/services/campaignMessageService";
import {
  verifyMailgunWebhookSignature,
  receiveMailgunWebhook
} from "../../../backend/src/controllers/emailWebhookController";
import { formatLocalDateTimeMin } from "../utils/campaignDateHelper";

describe("Campaign Pause, Retry-Failed, Schedule Min & Mailgun Webhook", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockModels.CampaignRecipient.findAll.mockResolvedValue([]);
    mockModels.EmailSuppression.findOne.mockResolvedValue(null);
  });

  test("pauseMessage moves SENDING message to PAUSED and resets in-flight SENDING recipients to QUEUED", async () => {
    const msgMock = {
      id: "msg-sending-1",
      campaignId: "camp-1",
      status: "SENDING",
      save: jest.fn().mockResolvedValue(true)
    };
    mockModels.CampaignMessage.findOne.mockResolvedValueOnce(msgMock);
    mockModels.CampaignRecipient.update.mockResolvedValueOnce([3]);

    const paused = await pauseMessage("camp-1", "msg-sending-1");
    expect(paused.status).toBe("PAUSED");
    expect(msgMock.save).toHaveBeenCalled();
    expect(mockModels.CampaignRecipient.update).toHaveBeenCalledWith(
      { status: "QUEUED" },
      { where: { campaignMessageId: "msg-sending-1", status: "SENDING" } }
    );
  });

  test("resumeMessageSend accepts PAUSED messages and retries FAILED rows when retryFailed: true", async () => {
    const msgMock = {
      id: "msg-paused-retry",
      campaignId: "camp-1",
      status: "PAUSED",
      save: jest.fn().mockResolvedValue(true)
    };
    mockModels.CampaignMessage.findOne.mockResolvedValueOnce(msgMock);
    mockModels.Campaign.findByPk.mockResolvedValueOnce({ id: "camp-1", name: "Cabin Promo" });
    mockModels.CampaignRecipient.update.mockResolvedValue([2]);
    mockModels.CampaignRecipient.count.mockResolvedValueOnce(4);

    const result = await resumeMessageSend("camp-1", "msg-paused-retry", {
      confirm: true,
      retryFailed: true
    });

    expect(mockModels.CampaignRecipient.update).toHaveBeenCalledWith(
      { status: "QUEUED", error: null },
      { where: { campaignMessageId: "msg-paused-retry", status: "FAILED" } }
    );
    expect(result.recipientCount).toBe(4);
    expect(result.status).toBe("SENDING");
  });

  test("formatLocalDateTimeMin returns YYYY-MM-DDTHH:mm in local time", () => {
    const minStr = formatLocalDateTimeMin(60000);
    expect(minStr).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  test("Mailgun webhook verifies HMAC signature, records deliveredAt, and suppresses permanent bounces", async () => {
    const signingKey = "test-mailgun-signing-key";
    process.env.MAILGUN_WEBHOOK_SIGNING_KEY = signingKey;

    const ts = "1700000000";
    const token = "abc123token";
    const validSig = crypto.createHmac("sha256", signingKey).update(`${ts}${token}`).digest("hex");

    expect(verifyMailgunWebhookSignature(ts, token, validSig, signingKey)).toBe(true);
    expect(verifyMailgunWebhookSignature(ts, token, "0".repeat(64), signingKey)).toBe(false);

    // 1. Reject invalid signature with 401
    let badStatus = 200;
    await receiveMailgunWebhook(
      {
        body: {
          signature: { timestamp: ts, token, signature: "0".repeat(64) },
          "event-data": { event: "delivered" }
        }
      } as any,
      { status: (c: number) => { badStatus = c; return { json: () => {} }; } } as any
    );
    expect(badStatus).toBe(401);

    // 2. Delivered event stamps deliveredAt
    const recDelivered: any = {
      id: "rec-mg-1",
      providerMessageId: "<msg-123@mailgun.test>",
      deliveredAt: null,
      save: jest.fn().mockResolvedValue(true)
    };
    (sequelize.models.CampaignRecipient.findOne as jest.Mock).mockResolvedValueOnce(recDelivered);
    let deliveredRes: any = null;
    await receiveMailgunWebhook(
      {
        body: {
          signature: { timestamp: ts, token, signature: validSig },
          "event-data": {
            event: "delivered",
            recipient: "buyer@client.sa",
            timestamp: 1700000100,
            message: { headers: { "message-id": "msg-123@mailgun.test" } }
          }
        }
      } as any,
      { json: (d: any) => { deliveredRes = d; }, status: () => ({ json: () => {} }) } as any
    );
    expect(deliveredRes.ok).toBe(true);
    expect(recDelivered.deliveredAt).toBeInstanceOf(Date);
    expect(recDelivered.save).toHaveBeenCalled();

    // 3. Permanent bounce marks FAILED, adds EmailSuppression, opts out Lead & logs Activity
    const recBounce: any = {
      id: "rec-mg-2",
      providerMessageId: "<msg-456@mailgun.test>",
      status: "SENT",
      error: null,
      save: jest.fn().mockResolvedValue(true)
    };
    const leadBounce: any = {
      id: "lead-bounce-1",
      email: "dead@client.sa",
      optedOutEmail: false,
      save: jest.fn().mockResolvedValue(true)
    };
    (sequelize.models.CampaignRecipient.findOne as jest.Mock).mockResolvedValueOnce(recBounce);
    mockModels.EmailSuppression.findOne.mockResolvedValueOnce(null);
    mockModels.EmailSuppression.create.mockResolvedValueOnce({});
    mockModels.Lead.findOne.mockResolvedValueOnce(leadBounce);
    mockModels.Activity.create.mockResolvedValueOnce({});

    await receiveMailgunWebhook(
      {
        body: {
          signature: { timestamp: ts, token, signature: validSig },
          "event-data": {
            event: "failed",
            severity: "permanent",
            recipient: "dead@client.sa",
            "delivery-status": { description: "550 5.1.1 User Unknown" },
            message: { headers: { "message-id": "<msg-456@mailgun.test>" } }
          }
        }
      } as any,
      { json: () => {}, status: () => ({ json: () => {} }) } as any
    );

    expect(recBounce.status).toBe("FAILED");
    expect(recBounce.error).toContain("550");
    expect(mockModels.EmailSuppression.create).toHaveBeenCalledWith(
      expect.objectContaining({
        email: "dead@client.sa",
        reason: "hard_bounce",
        source: "mailgun_webhook"
      })
    );
    expect(leadBounce.optedOutEmail).toBe(true);
    expect(leadBounce.save).toHaveBeenCalled();
    delete process.env.MAILGUN_WEBHOOK_SIGNING_KEY;
  });
});
