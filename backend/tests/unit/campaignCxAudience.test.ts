import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { sequelize } from "@nexus-crm/database";
import {
  computeAudience,
  buildCampaignUnsubscribeUrl
} from "../../src/services/campaignMessageService";
import { verifySignedOptOutToken } from "../../src/services/workOrderNotificationService";

describe("Campaign Existing Customers (CX) & Everyone (ALL_CRM) Audience Tests", () => {
  let origLeadFindAll: any;
  let origContactFindAll: any;
  let origAccountFindAll: any;
  let origSuppressionFindAll: any;

  beforeEach(() => {
    origLeadFindAll = sequelize.models.Lead.findAll;
    origContactFindAll = sequelize.models.Contact.findAll;
    origAccountFindAll = sequelize.models.Account.findAll;
    origSuppressionFindAll = sequelize.models.EmailSuppression?.findAll;
  });

  afterEach(() => {
    sequelize.models.Lead.findAll = origLeadFindAll;
    sequelize.models.Contact.findAll = origContactFindAll;
    sequelize.models.Account.findAll = origAccountFindAll;
    if (sequelize.models.EmailSuppression && origSuppressionFindAll) {
      sequelize.models.EmailSuppression.findAll = origSuppressionFindAll;
    }
  });

  it("EXISTING_CUSTOMERS unions Converted/Won Leads + Contacts + Accounts, deduplicates, and honors global EmailSuppression", async () => {
    if (sequelize.models.EmailSuppression) {
      (sequelize.models.EmailSuppression as any).findAll = async () => [
        { email: "unsubscribed.cx@client.com" }
      ];
    }

    (sequelize.models.Lead as any).findAll = async (opts: any) => {
      if (opts?.where?.optedOutEmail) return [{ email: "lead.optout@client.com" }];
      return [
        { id: "lead-conv-1", email: "vip.converted@client.com", firstName: "Vip", lastName: "Converted", company: "Alpha Infra", industry: "Construction", status: "CONVERTED", optedOutEmail: false },
        { id: "lead-opt-1", email: "lead.optout@client.com", status: "CONVERTED", optedOutEmail: true }
      ];
    };

    (sequelize.models.Account as any).findAll = async () => [
      { id: "acc-1", name: "Alpha Infra", email: "vip.converted@client.com", industry: "Construction", primaryContactName: "Duplicate Should Skip" },
      { id: "acc-2", name: "Beta Builders", email: "billing@betabuilders.com", industry: "Construction", primaryContactName: "Tariq Mansoor" },
      { id: "acc-3", name: "Retail Co", email: "owner@retailco.com", industry: "Retail", primaryContactName: "Sara" }
    ];

    (sequelize.models.Contact as any).findAll = async () => [
      { id: "con-1", accountId: "acc-2", firstName: "Rami", lastName: "Ali", email: "rami@betabuilders.com" },
      { id: "con-2", accountId: "acc-1", firstName: "Muted", lastName: "Cx", email: "unsubscribed.cx@client.com" }
    ];

    const resAll = await computeAudience("camp-1", { audienceScope: "EXISTING_CUSTOMERS" });
    const emailsAll = resAll.eligibleLeads.map((l: any) => l.email).sort();
    assert.deepEqual(emailsAll, [
      "billing@betabuilders.com",
      "owner@retailco.com",
      "rami@betabuilders.com",
      "vip.converted@client.com"
    ]);
    assert.ok(resAll.excludedByReason.optedOut >= 2, "Must exclude both optedOutEmail lead and EmailSuppression contact");
    assert.ok(resAll.excludedByReason.duplicate >= 1, "Must deduplicate vip.converted@client.com");

    // Industry filter applies cleanly to Contacts & Accounts too
    const resConstr = await computeAudience("camp-1", {
      audienceScope: "EXISTING_CUSTOMERS",
      industry: ["Construction"]
    });
    const emailsConstr = resConstr.eligibleLeads.map((l: any) => l.email).sort();
    assert.deepEqual(emailsConstr, [
      "billing@betabuilders.com",
      "rami@betabuilders.com",
      "vip.converted@client.com"
    ]);
  });

  it("ALL_CRM combines active pipeline Leads + Existing Customers deduplicated cleanly", async () => {
    if (sequelize.models.EmailSuppression) {
      (sequelize.models.EmailSuppression as any).findAll = async () => [];
    }

    const allLeads = [
      { id: "lead-new-1", email: "prospect@newco.com", firstName: "New", status: "NEW", optedOutEmail: false },
      { id: "lead-conv-1", email: "customer@existing.com", firstName: "Existing", status: "CONVERTED", optedOutEmail: false },
      { id: "lead-lost-1", email: "lost@oldco.com", firstName: "Lost", status: "CLOSED_LOST", optedOutEmail: false }
    ];

    (sequelize.models.Lead as any).findAll = async (opts: any) => {
      if (opts?.where?.optedOutEmail) return [];
      if (opts?.where?.status) return [allLeads[1]];
      return allLeads;
    };

    (sequelize.models.Account as any).findAll = async () => [
      { id: "acc-1", name: "Existing Corp", email: "accounts@existing.com", primaryContactName: "Omar Z" }
    ];
    (sequelize.models.Contact as any).findAll = async () => [
      { id: "con-1", accountId: "acc-1", firstName: "Contact", lastName: "Person", email: "customer@existing.com" }
    ];

    const res = await computeAudience("camp-1", { audienceScope: "ALL_CRM" });
    const emails = res.eligibleLeads.map((l: any) => l.email).sort();
    assert.deepEqual(emails, [
      "accounts@existing.com",
      "customer@existing.com",
      "prospect@newco.com"
    ]);
    // Verify leadId is preserved for Lead matches rather than overwritten by Contact null id
    const custEntry = res.eligibleLeads.find((l: any) => l.email === "customer@existing.com");
    assert.equal(custEntry.id, "lead-conv-1");
  });

  it("buildCampaignUnsubscribeUrl uses leadId for Leads and signed opt-out token for CX/Manual recipients", () => {
    const leadUrl = buildCampaignUnsubscribeUrl("https://crm-k8g4.onrender.com", {
      id: "lead-uuid-123",
      email: "lead@example.com"
    });
    assert.equal(leadUrl, "https://crm-k8g4.onrender.com/api/v1/leads/unsubscribe/lead-uuid-123");

    const cxUrl = buildCampaignUnsubscribeUrl("https://crm-k8g4.onrender.com", {
      id: null,
      email: "cx.contact@company.com"
    });
    const tokenPart = decodeURIComponent(cxUrl.split("/api/v1/leads/unsubscribe/")[1]);
    assert.equal(verifySignedOptOutToken(tokenPart), "cx.contact@company.com");
  });
});
