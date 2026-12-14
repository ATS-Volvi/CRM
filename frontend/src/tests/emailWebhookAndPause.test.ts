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
  finalizeBroadcastDeliveryStatus,
  pauseMessage,
  resumeMessageSend
} from "../../../backend/src/services/campaignMessageService";
import {
  verifyMailgunWebhookSignature,
  receiveMailgunWebhook
} from "../../../backend/src/controllers/emailWebhookController";
import { getCampaignMessageRecipients } from "../../../backend/src/controllers/campaignMessageController";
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

  test("finalizeBroadcastDeliveryStatus marks PARTIAL when sent and failed exist, FAILED when all failed, SENT when zero failed", async () => {
    const partialMsg: any = { id: "msg-partial", status: "SENDING", save: jest.fn().mockResolvedValue(true) };
    mockModels.CampaignMessage.findByPk.mockResolvedValueOnce(partialMsg);
    mockModels.CampaignRecipient.count
      .mockResolvedValueOnce(0) // remainingUnsent
      .mockResolvedValueOnce(8) // sentCount
      .mockResolvedValueOnce(2); // failedCount

    await finalizeBroadcastDeliveryStatus("msg-partial");
    expect(partialMsg.status).toBe("PARTIAL");

    const failedMsg: any = { id: "msg-failed", status: "SENDING", save: jest.fn().mockResolvedValue(true) };
    mockModels.CampaignMessage.findByPk.mockResolvedValueOnce(failedMsg);
    mockModels.CampaignRecipient.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(3);

    await finalizeBroadcastDeliveryStatus("msg-failed");
    expect(failedMsg.status).toBe("FAILED");

    const sentMsg: any = { id: "msg-sent", status: "SENDING", save: jest.fn().mockResolvedValue(true) };
    mockModels.CampaignMessage.findByPk.mockResolvedValueOnce(sentMsg);
    mockModels.CampaignRecipient.count
      .mockResolvedValueOnce(0)
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(0);

    await finalizeBroadcastDeliveryStatus("msg-sent");
    expect(sentMsg.status).toBe("SENT");
  });

  test("resumeMessageSend allows historical SENT messages only when retryFailed is true", async () => {
    const sentMsg: any = { id: "msg-hist-sent", campaignId: "camp-1", status: "SENT", save: jest.fn().mockResolvedValue(true) };
    mockModels.CampaignMessage.findOne.mockResolvedValueOnce(sentMsg);

    await expect(
      resumeMessageSend("camp-1", "msg-hist-sent", { confirm: true, retryFailed: false })
    ).rejects.toThrow(/PAUSED, PARTIAL, or FAILED/);

    mockModels.CampaignMessage.findOne.mockResolvedValueOnce(sentMsg);
    mockModels.Campaign.findByPk.mockResolvedValueOnce({ id: "camp-1", name: "Re-test" });
    mockModels.CampaignRecipient.update.mockResolvedValue([2]);
    mockModels.CampaignRecipient.count.mockResolvedValueOnce(2);

    const retried = await resumeMessageSend("camp-1", "msg-hist-sent", { confirm: true, retryFailed: true });
    expect(retried.status).toBe("SENDING");
    expect(retried.recipientCount).toBe(2);
  });

  test("getCampaignMessageRecipients filters by search and exports formula-safe CSV", async () => {
    mockModels.CampaignMessage.findOne.mockResolvedValueOnce({ id: "msg-1", campaignId: "camp-1" });
    mockModels.CampaignRecipient.findAll.mockResolvedValueOnce([
      {
        email: "bad@test.sa",
        phone: null,
        status: "FAILED",
        sentAt: null,
        deliveredAt: null,
        readAt: null,
        openedAt: null,
        clickedAt: null,
        unsubscribedAt: null,
        skipReason: null,
        error: "=CMD|calc"
      }
    ]);

    const headers: Record<string, string> = {};
    let sentCsv = "";
    let sentCode = 0;
    await getCampaignMessageRecipients(
      {
        params: { id: "camp-1", messageId: "msg-1" },
        query: { status: "FAILED", search: "bad@test", format: "csv" }
      } as any,
      {
        setHeader: (k: string, v: string) => {
          headers[k] = v;
        },
        status: (code: number) => ({
          send: (body: string) => {
            sentCode = code;
            sentCsv = body;
          },
          json: () => {}
        })
      } as any
    );

    expect(sentCode).toBe(200);
    expect(headers["Content-Type"]).toContain("text/csv");
    expect(sentCsv).toContain("Email,Phone,Status");
    expect(sentCsv).toContain("bad@test.sa,,FAILED");
    expect(sentCsv).toContain("'=CMD|calc");
    const callArg = (mockModels.CampaignRecipient.findAll as jest.Mock).mock.calls[0][0];
    expect(callArg.where.status).toBe("FAILED");
  });
});
