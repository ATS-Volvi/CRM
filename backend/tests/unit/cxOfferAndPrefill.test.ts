import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { sequelize } from "@nexus-crm/database";
import {
  createSignedOfferToken,
  verifySignedOfferToken,
  personalizePreviewLinksForTestEmail,
  extractFeaturedProductsFromMessage,
  handleClickTracking,
  getPublicOfferDetails,
  confirmPublicOfferInterest,
  getPublicStorefrontCatalog,
  submitPublicCatalogQuote,
  getCampaignOfferConfig,
  saveCampaignOfferConfig,
  getStorefrontDefaultHeroConfig,
  saveStorefrontDefaultHeroConfig,
  getPublicCampaignStorefront,
  submitPublicCampaignStorefrontQuote,
  renderWhatsAppTemplateVariables,
  buildCampaignStorefrontPublicUrl,
  computeWhatsAppAudience
} from "../../src/services/campaignMessageService";
import {
  extractPriceBookStorefrontMeta,
  mergePriceBookStorefrontMeta
} from "../../src/utils/priceBookMeta";

describe("CX 1-Click Offer Page, Token Signing & Smart Pre-Fill", () => {
  test("createSignedOfferToken and verifySignedOfferToken verify payloads and reject tampered/expired tokens", () => {
    const token = createSignedOfferToken({
      r: "rec-cx-1",
      c: "camp-1",
      cn: "Summer Cabins",
      cc: "EM-SUM",
      a: "acc-1",
      k: "con-1",
      e: "Buyer@Acme.com",
      fn: "Sara",
      ln: "Khan",
      co: "Acme Builders",
      t: "Porta Cabins"
    });

    const parsed = verifySignedOfferToken(token);
    assert.ok(parsed);
    assert.equal(parsed?.e, "buyer@acme.com");
    assert.equal(parsed?.a, "acc-1");
    assert.equal(parsed?.co, "Acme Builders");
    assert.equal(parsed?.t, "Porta Cabins");

    // Tampered token must fail
    const tampered = `${token.slice(0, -1)}${token.endsWith("a") ? "b" : "a"}`;
    assert.equal(verifySignedOfferToken(tampered), null);

    // Expired token must fail
    const expiredToken = createSignedOfferToken({
      e: "buyer@acme.com",
      exp: Date.now() - 1000
    });
    assert.equal(verifySignedOfferToken(expiredToken), null);
  });

  test("personalizePreviewLinksForTestEmail pre-fills /quote links and upgrades /offer links with preview tokens", () => {
    const html = `
      <a href="http://localhost:5173/quote?utm_campaign=EM-SUM" data-nexus-tag="Porta Cabins">Poster</a>
      <a href="http://localhost:5173/offer?utm_campaign=EM-SUM" data-nexus-tag="Modular Kitchen">Offer</a>
      <a href="http://localhost:5506/api/v1/leads/unsubscribe/preview">Unsub</a>
    `;
    const sampleLead = {
      id: "preview",
      firstName: "Alex",
      lastName: "Morgan",
      company: "Acme Corp"
    };

    const result = personalizePreviewLinksForTestEmail(html, sampleLead, "alex@client.com", {
      id: "camp-1",
      code: "EM-SUM",
      name: "Summer Promo"
    });

    assert.ok(result.includes("firstName=Alex"));
    assert.ok(result.includes("company=Acme+Corp"));
    assert.ok(result.includes("email=alex%40client.com"));
    assert.ok(result.includes("http://localhost:5173/offer/"));
    assert.ok(result.includes("http://localhost:5506/api/v1/leads/unsubscribe/preview"));
  });

  test("handleClickTracking enriches Contact/Account CX click, notifies Account owner, and upgrades /quote to /offer/:token", async () => {
    const models = sequelize.models as any;
    const origRecFind = models.CampaignRecipient.findByPk;
    const origCampFind = models.Campaign.findByPk;
    const origLeadFind = models.Lead.findByPk;
    const origLeadFindOne = models.Lead.findOne;
    const origContactFindOne = models.Contact.findOne;
    const origAccountFindByPk = models.Account.findByPk;
    const origDealFindOne = models.Deal.findOne;
    const origAttrCreate = models.AttributionEvent.create;
    const origActCreate = models.Activity.create;
    const origNotifCreate = models.Notification.create;

    const createdNotifications: any[] = [];
    const createdActivities: any[] = [];

    models.CampaignRecipient.findByPk = async () => ({
      id: "rec-cx-99",
      campaignMessageId: "msg-99",
      leadId: null,
      email: "tariq@desertsteel.sa",
      phone: "+966501112233",
      openedAt: null,
      clickedAt: null,
      message: { campaignId: "camp-99", name: "CX Promo" },
      save: async () => {}
    });
    models.Campaign.findByPk = async () => ({ id: "camp-99", code: "EM-CX", name: "Q4 Steel Offer" });
    models.Lead.findByPk = async () => null;
    models.Contact.findOne = async () => ({
      id: "con-99",
      accountId: "acc-99",
      firstName: "Tariq",
      lastName: "Al-Harbi",
      email: "tariq@desertsteel.sa",
      phone: "+966501112233"
    });
    models.Account.findByPk = async () => ({
      id: "acc-99",
      name: "Desert Steel Co"
    });
    models.Deal.findOne = async () => ({ id: "deal-old", ownerId: "rep-owner-99" });
    models.Lead.findOne = async () => null;
    models.AttributionEvent.create = async () => ({});
    models.Activity.create = async (payload: any) => {
      createdActivities.push(payload);
      return payload;
    };
    models.Notification.create = async (payload: any) => {
      createdNotifications.push(payload);
      return payload;
    };

    try {
      const { redirectUrl } = await handleClickTracking(
        "rec-cx-99",
        "https://crm.example.com/quote?utm_campaign=EM-CX",
        "Porta Cabins"
      );

      assert.ok(redirectUrl);
      assert.ok(redirectUrl.startsWith("https://crm.example.com/offer/"));
      assert.equal(createdNotifications.length, 1);
      assert.equal(createdNotifications[0].userId, "rep-owner-99");
      assert.ok(createdNotifications[0].title.includes("Hot CX Click: Tariq Al-Harbi"));
      assert.equal(createdActivities.length, 1);
      assert.equal(createdActivities[0].customerId, "acc-99");

      const tokenPart = new URL(redirectUrl).pathname.replace("/offer/", "");
      const verified = verifySignedOfferToken(tokenPart);
      assert.equal(verified?.a, "acc-99");
      assert.equal(verified?.fn, "Tariq");
      assert.equal(verified?.co, "Desert Steel Co");
    } finally {
      models.CampaignRecipient.findByPk = origRecFind;
      models.Campaign.findByPk = origCampFind;
      models.Lead.findByPk = origLeadFind;
      models.Lead.findOne = origLeadFindOne;
      models.Contact.findOne = origContactFindOne;
      models.Account.findByPk = origAccountFindByPk;
      models.Deal.findOne = origDealFindOne;
      models.AttributionEvent.create = origAttrCreate;
      models.Activity.create = origActCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("handleClickTracking keeps active pipeline Leads on pre-filled /quote (no regression)", async () => {
    const models = sequelize.models as any;
    const origRecFind = models.CampaignRecipient.findByPk;
    const origCampFind = models.Campaign.findByPk;
    const origLeadFind = models.Lead.findByPk;
    const origAttrCreate = models.AttributionEvent.create;
    const origActCreate = models.Activity.create;
    const origNotifCreate = models.Notification.create;

    models.CampaignRecipient.findByPk = async () => ({
      id: "rec-lead-1",
      campaignMessageId: "msg-1",
      leadId: "lead-active-1",
      email: "lester@acme.com",
      openedAt: null,
      clickedAt: null,
      message: { campaignId: "camp-1", name: "Cabin Offer" },
      save: async () => {}
    });
    models.Campaign.findByPk = async () => ({ id: "camp-1", code: "EM-NEW", name: "Cabin Offer" });
    models.Lead.findByPk = async () => ({
      id: "lead-active-1",
      firstName: "Lester",
      lastName: "Burnham",
      company: "Acme Corp",
      email: "lester@acme.com",
      status: "QUALIFIED",
      leadScore: 60,
      assignedToId: "rep-1",
      save: async () => {}
    });
    models.AttributionEvent.create = async () => ({});
    models.Activity.create = async () => ({});
    models.Notification.create = async () => ({});

    try {
      const { redirectUrl } = await handleClickTracking(
        "rec-lead-1",
        "http://localhost:5173/quote",
        "Porta Cabins"
      );
      assert.ok(redirectUrl);
      const parsed = new URL(redirectUrl);
      assert.equal(parsed.pathname, "/quote");
      assert.equal(parsed.searchParams.get("firstName"), "Lester");
      assert.equal(parsed.searchParams.get("company"), "Acme Corp");
    } finally {
      models.CampaignRecipient.findByPk = origRecFind;
      models.Campaign.findByPk = origCampFind;
      models.Lead.findByPk = origLeadFind;
      models.AttributionEvent.create = origAttrCreate;
      models.Activity.create = origActCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("confirmPublicOfferInterest logs Deal, Task, Activity, Notification, and enforces idempotency", async () => {
    const models = sequelize.models as any;
    const origCampFind = models.Campaign.findByPk;
    const origAccFind = models.Account.findByPk;
    const origLeadFind = models.Lead.findByPk;
    const origDealFindOne = models.Deal.findOne;
    const origStageFindOne = models.PipelineStage.findOne;
    const origRecFind = models.CampaignRecipient.findByPk;
    const origAttrFindOne = models.AttributionEvent.findOne;
    const origAttrCreate = models.AttributionEvent.create;
    const origActCreate = models.Activity.create;
    const origTaskCreate = models.Task.create;
    const origDealCreate = models.Deal.create;
    const origNotifCreate = models.Notification.create;

    let confirmedCount = 0;
    let createdDeal: any = null;
    let createdTask: any = null;
    let createdNotif: any = null;

    models.Campaign.findByPk = async () => ({ id: "camp-cx-1", code: "EM-Q4", name: "Q4 Renewal" });
    models.Account.findByPk = async () => ({ id: "acc-cx-1", name: "Desert Steel Co", phone: "+966501112233" });
    models.Lead.findByPk = async () => null;
    models.Deal.findOne = async () => ({ ownerId: "rep-7" });
    models.PipelineStage.findOne = async () => ({ id: "stage-1" });
    models.CampaignRecipient.findByPk = async () => null;
    models.AttributionEvent.findOne = async () => (confirmedCount > 0 ? { id: "attr-existing" } : null);
    models.AttributionEvent.create = async (p: any) => {
      confirmedCount++;
      return p;
    };
    models.Activity.create = async (p: any) => p;
    models.Task.create = async (p: any) => {
      createdTask = p;
      return p;
    };
    models.Deal.create = async (p: any) => {
      createdDeal = p;
      return p;
    };
    models.Notification.create = async (p: any) => {
      createdNotif = p;
      return p;
    };

    try {
      const token = createSignedOfferToken({
        r: "rec-cx-offer-1",
        c: "camp-cx-1",
        cn: "Q4 Renewal",
        cc: "EM-Q4",
        a: "acc-cx-1",
        e: "buyer@desertsteel.sa",
        fn: "Tariq",
        co: "Desert Steel Co",
        t: "Porta Cabins"
      });

      const details = await getPublicOfferDetails(token);
      assert.equal(details?.valid, true);
      assert.equal(details?.customer.company, "Desert Steel Co");
      assert.equal(details?.interestTag, "Porta Cabins");

      const first = await confirmPublicOfferInterest(token, {
        notes: "Need 4 units in Jubail next week",
        preferredContact: "whatsapp"
      });
      assert.equal(first.success, true);
      assert.equal(first.alreadyConfirmed, false);
      assert.equal(first.dealCreated, true);
      assert.equal(first.taskCreated, true);
      assert.equal(createdDeal.accountId, "acc-cx-1");
      assert.equal(createdDeal.ownerId, "rep-7");
      assert.equal(createdTask.priority, "High");
      assert.ok(createdNotif.title.includes("Offer Confirmed"));

      // Second click returns idempotent alreadyConfirmed without duplicating Deal/Task
      const second = await confirmPublicOfferInterest(token, { notes: "Double click" });
      assert.equal(second.success, true);
      assert.equal(second.alreadyConfirmed, true);
      assert.equal(second.dealCreated, false);
      assert.equal(second.taskCreated, false);
    } finally {
      models.Campaign.findByPk = origCampFind;
      models.Account.findByPk = origAccFind;
      models.Lead.findByPk = origLeadFind;
      models.Deal.findOne = origDealFindOne;
      models.PipelineStage.findOne = origStageFindOne;
      models.CampaignRecipient.findByPk = origRecFind;
      models.AttributionEvent.findOne = origAttrFindOne;
      models.AttributionEvent.create = origAttrCreate;
      models.Activity.create = origActCreate;
      models.Task.create = origTaskCreate;
      models.Deal.create = origDealCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("extractFeaturedProductsFromMessage decodes builder state & getPublicOfferDetails/confirmPublicOfferInterest create Deal + Draft Quote", async () => {
    const stateObj = {
      theme: "dark_promo",
      brandName: "FACE",
      featuredProducts: [
        { productId: "prod-cabin-20", promoPrice: 12000, promoBadge: "20% Off" },
        { productId: "prod-kit-1", promoPrice: null, promoBadge: "Featured" }
      ],
      blocks: []
    };
    const encodedState = Buffer.from(JSON.stringify(stateObj)).toString("base64");
    const sampleHtml = `<!-- NEXUS_EMAIL_BUILDER_V1:${encodedState} --><a href="http://localhost:5173/quote?utm_campaign=EM-PROD" data-nexus-tag="Cabins">Shop</a>`;

    const extracted = extractFeaturedProductsFromMessage(sampleHtml);
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].productId, "prod-cabin-20");
    assert.equal(extracted[0].promoPrice, 12000);
    assert.equal(extracted[0].promoBadge, "20% Off");

    // Test email preview upgrades /quote to /offer/:token carrying featuredProducts when products attached
    const previewHtml = personalizePreviewLinksForTestEmail(
      sampleHtml,
      { id: "preview", firstName: "Alex", company: "Acme Corp" },
      "alex@acme.com",
      { id: "camp-prod", code: "EM-PROD", name: "Cabin Showcase" }
    );
    assert.ok(previewHtml.includes("http://localhost:5173/offer/"));

    const models = sequelize.models as any;
    const origPriceBookFindAll = models.PriceBookEntry.findAll;
    const origCampFind = models.Campaign.findByPk;
    const origMsgFind = models.CampaignMessage.findByPk;
    const origAccFind = models.Account.findByPk;
    const origLeadFind = models.Lead.findByPk;
    const origDealFindOne = models.Deal.findOne;
    const origStageFindOne = models.PipelineStage.findOne;
    const origRecFind = models.CampaignRecipient.findByPk;
    const origAttrFindOne = models.AttributionEvent.findOne;
    const origAttrCreate = models.AttributionEvent.create;
    const origActCreate = models.Activity.create;
    const origTaskCreate = models.Task.create;
    const origDealCreate = models.Deal.create;
    const origQuoteCreate = models.Quote.create;
    const origQuoteLineCreate = models.QuoteLineItem.create;
    const origNotifCreate = models.Notification.create;

    let createdDeal: any = null;
    let createdQuote: any = null;
    const createdQuoteLines: any[] = [];
    let createdNotif: any = null;

    models.PriceBookEntry.findAll = async () => [
      {
        id: "prod-cabin-20",
        sku: "CAB-20",
        name: "20ft Modular Office Cabin",
        description: "Insulated portable cabin",
        category: "Porta Cabins",
        unitPrice: 15000,
        internalCost: 9000 // Must NEVER leak into public response
      },
      {
        id: "prod-kit-1",
        sku: "KIT-01",
        name: "Safety Kit",
        description: "Yard PPE bundle",
        category: "Safety",
        unitPrice: 500
      }
    ];
    models.Campaign.findByPk = async () => ({
      id: "camp-prod",
      code: "EM-PROD",
      name: "Cabin Showcase",
      currency: "SAR"
    });
    models.CampaignMessage.findByPk = async () => ({
      id: "msg-prod-1",
      bodyHtml: sampleHtml,
      audienceFilter: null
    });
    models.Account.findByPk = async () => ({ id: "acc-p-1", name: "Gulf Builders" });
    models.Lead.findByPk = async () => null;
    models.Deal.findOne = async () => ({ ownerId: "rep-showcase-1" });
    models.PipelineStage.findOne = async () => ({ id: "stage-1" });
    models.CampaignRecipient.findByPk = async () => null;
    models.AttributionEvent.findOne = async () => null;
    models.AttributionEvent.create = async (p: any) => p;
    models.Activity.create = async (p: any) => p;
    models.Task.create = async (p: any) => p;
    models.Deal.create = async (p: any) => {
      createdDeal = p;
      return p;
    };
    models.Quote.create = async (p: any) => {
      createdQuote = p;
      return p;
    };
    models.QuoteLineItem.create = async (p: any) => {
      createdQuoteLines.push(p);
      return p;
    };
    models.Notification.create = async (p: any) => {
      createdNotif = p;
      return p;
    };

    try {
      const token = createSignedOfferToken({
        r: "rec-showcase-1",
        m: "msg-prod-1",
        c: "camp-prod",
        a: "acc-p-1",
        e: "buyer@gulfbuilders.sa",
        fn: "Omar",
        co: "Gulf Builders"
      });

      const offerDetails = await getPublicOfferDetails(token);
      assert.equal(offerDetails?.products?.length, 2);
      assert.equal(offerDetails?.currency, "SAR");
      assert.equal(offerDetails?.products?.[0].effectivePrice, 12000);
      assert.equal(offerDetails?.products?.[0].promoBadge, "20% Off");
      assert.equal((offerDetails?.products?.[0] as any).internalCost, undefined);

      const confirmed = await confirmPublicOfferInterest(token, {
        notes: "Urgent delivery to Dammam",
        preferredContact: "whatsapp",
        selectedItems: [
          { productId: "prod-cabin-20", quantity: 3 }, // 3 * 12000 = 36000
          { productId: "prod-kit-1", quantity: 4 }     // 4 * 500 = 2000 -> total 38000
        ]
      });

      assert.equal(confirmed.success, true);
      assert.equal(confirmed.dealCreated, true);
      assert.equal(confirmed.quoteCreated, true);
      assert.equal(confirmed.estimatedTotal, 38000);
      assert.equal(confirmed.selectedCount, 7);
      assert.match(String(confirmed.quoteNumber || ""), /^Q-CMP-/);
      assert.equal(confirmed.receiptEmailSent, true);
      assert.equal(createdDeal.amount, 38000);
      assert.equal(createdQuote.totalAmount, 38000);
      assert.equal(createdQuote.status, "Draft");
      assert.equal(createdQuoteLines.length, 2);
      assert.equal(createdQuoteLines[0].unitPrice, 12000);
      assert.equal(createdQuoteLines[0].totalPrice, 36000);
      assert.ok(createdNotif.message.includes("3x 20ft Modular Office Cabin"));
      assert.ok(createdNotif.message.includes("38,000"));
    } finally {
      models.PriceBookEntry.findAll = origPriceBookFindAll;
      models.Campaign.findByPk = origCampFind;
      models.CampaignMessage.findByPk = origMsgFind;
      models.Account.findByPk = origAccFind;
      models.Lead.findByPk = origLeadFind;
      models.Deal.findOne = origDealFindOne;
      models.PipelineStage.findOne = origStageFindOne;
      models.CampaignRecipient.findByPk = origRecFind;
      models.AttributionEvent.findOne = origAttrFindOne;
      models.AttributionEvent.create = origAttrCreate;
      models.Activity.create = origActCreate;
      models.Task.create = origTaskCreate;
      models.Deal.create = origDealCreate;
      models.Quote.create = origQuoteCreate;
      models.QuoteLineItem.create = origQuoteLineCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("expired campaign drops promo prices, serves standard catalog fallback, and refuses expired discounts server-side", async () => {
    const models = sequelize.models as any;
    const origPriceBookFindAll = models.PriceBookEntry.findAll;
    const origCampFind = models.Campaign.findByPk;
    const origMsgFind = models.CampaignMessage.findByPk;
    const origAccFind = models.Account.findByPk;
    const origLeadFind = models.Lead.findByPk;
    const origLeadFindOne = models.Lead.findOne;
    const origLeadCreate = models.Lead.create;
    const origDealFindOne = models.Deal.findOne;
    const origStageFindOne = models.PipelineStage.findOne;
    const origRecFind = models.CampaignRecipient.findByPk;
    const origAttrFindOne = models.AttributionEvent.findOne;
    const origAttrCreate = models.AttributionEvent.create;
    const origActCreate = models.Activity.create;
    const origTaskCreate = models.Task.create;
    const origDealCreate = models.Deal.create;
    const origQuoteCreate = models.Quote.create;
    const origQuoteLineCreate = models.QuoteLineItem.create;
    const origNotifCreate = models.Notification.create;

    let createdLead: any = null;
    let createdQuoteLines: any[] = [];
    let createdDeal: any = null;

    models.PriceBookEntry.findAll = async () => [
      {
        id: "prod-cabin-exp",
        sku: "CAB-EXP-1",
        name: "Modular Cabin",
        description: "Insulated office cabin",
        category: "Cabins",
        unitPrice: 15000,
        internalCost: 9000,
        toJSON() {
          return { ...this };
        }
      }
    ];
    models.Campaign.findByPk = async () => ({
      id: "camp-expired",
      name: "Past Flash Sale",
      code: "EM-PAST",
      currency: "SAR",
      status: "Completed",
      endDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000)
    });
    models.CampaignMessage.findByPk = async () => ({
      id: "msg-exp",
      campaignId: "camp-expired",
      bodyHtml: `<!-- NEXUS_EMAIL_BUILDER_V1:${Buffer.from(
        JSON.stringify({
          theme: "dark_promo",
          featuredProducts: [{ productId: "prod-cabin-exp", promoPrice: 10000, promoBadge: "Flash" }],
          blocks: [
            { id: "p1", type: "poster", imageUrl: "https://cdn.example.com/sale.jpg", clickUrl: "https://x" },
            {
              id: "t1",
              type: "text",
              heading: "Hi {{firstName}}, don't miss this exclusive offer!",
              body: "Tap the poster above or click below to view details for {{company}}."
            }
          ]
        })
      ).toString("base64")} -->`,
      audienceFilter: null
    });
    models.Account.findByPk = async () => null;
    models.Lead.findByPk = async () => null;
    models.Lead.findOne = async () => null;
    models.Lead.create = async (p: any) => {
      createdLead = { ...p, save: async () => {} };
      return createdLead;
    };
    models.Deal.findOne = async () => ({ ownerId: "rep-1" });
    models.PipelineStage.findOne = async () => ({ id: "stage-1" });
    models.CampaignRecipient.findByPk = async () => null;
    models.AttributionEvent.findOne = async () => null;
    models.AttributionEvent.create = async (p: any) => p;
    models.Activity.create = async (p: any) => p;
    models.Task.create = async (p: any) => p;
    models.Deal.create = async (p: any) => {
      createdDeal = p;
      return p;
    };
    models.Quote.create = async (p: any) => p;
    models.QuoteLineItem.create = async (p: any) => {
      createdQuoteLines.push(p);
      return p;
    };
    models.Notification.create = async (p: any) => p;

    try {
      const token = createSignedOfferToken({
        r: "rec-exp-1",
        m: "msg-exp",
        c: "camp-expired",
        e: "manual-prospect@acme.sa"
      });
      const details = await getPublicOfferDetails(token);
      assert.equal(details?.isExpired, true);
      assert.equal(details?.products?.length, 0);
      assert.equal(details?.catalogProducts?.length, 1);
      assert.equal(details?.catalogProducts?.[0].effectivePrice, 15000);
      assert.equal(details?.catalogProducts?.[0].promoPrice, null);
      assert.equal(details?.heroBannerUrl, null);
      assert.equal(details?.heroTitle, "Hi there, don't miss this exclusive offer!");
      assert.equal(details?.heroSubtitle, null);

      // Server-side guard refuses expired promoPrice (10000) and charges standard unitPrice (15000)
      const res = await confirmPublicOfferInterest(token, {
        selectedItems: [{ productId: "prod-cabin-exp", quantity: 2 }]
      });
      assert.equal(res.dealCreated, true);
      assert.equal(res.quoteCreated, true);
      assert.equal(res.estimatedTotal, 30000);
      assert.equal(createdLead?.email, "manual-prospect@acme.sa");
      assert.equal(createdDeal?.amount, 30000);
      assert.equal(createdQuoteLines[0].unitPrice, 15000);
    } finally {
      models.PriceBookEntry.findAll = origPriceBookFindAll;
      models.Campaign.findByPk = origCampFind;
      models.CampaignMessage.findByPk = origMsgFind;
      models.Account.findByPk = origAccFind;
      models.Lead.findByPk = origLeadFind;
      models.Lead.findOne = origLeadFindOne;
      models.Lead.create = origLeadCreate;
      models.Deal.findOne = origDealFindOne;
      models.PipelineStage.findOne = origStageFindOne;
      models.CampaignRecipient.findByPk = origRecFind;
      models.AttributionEvent.findOne = origAttrFindOne;
      models.AttributionEvent.create = origAttrCreate;
      models.Activity.create = origActCreate;
      models.Task.create = origTaskCreate;
      models.Deal.create = origDealCreate;
      models.Quote.create = origQuoteCreate;
      models.QuoteLineItem.create = origQuoteLineCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("getPublicStorefrontCatalog and submitPublicCatalogQuote create Lead, Deal, and Draft Quote safely", async () => {
    const models = sequelize.models as any;
    const origPriceBookFindAll = models.PriceBookEntry.findAll;
    const origLeadFindOne = models.Lead.findOne;
    const origLeadCreate = models.Lead.create;
    const origDealFindOne = models.Deal.findOne;
    const origStageFindOne = models.PipelineStage.findOne;
    const origUserFindOne = models.User.findOne;
    const origActCreate = models.Activity.create;
    const origTaskCreate = models.Task.create;
    const origDealCreate = models.Deal.create;
    const origQuoteCreate = models.Quote.create;
    const origQuoteLineCreate = models.QuoteLineItem.create;
    const origNotifCreate = models.Notification.create;

    let createdLead: any = null;
    let createdDeal: any = null;
    let createdQuote: any = null;
    let createdNotif: any = null;

    models.PriceBookEntry.findAll = async () => [
      {
        id: "prod-bw-1",
        sku: "BOR-1",
        name: "Borewell Drilling",
        description: "Unit: running ft | Estimated Rate: ₹120",
        category: "Borewell & Water Treatment",
        unitPrice: 120,
        internalCost: 70,
        toJSON() {
          return { ...this };
        }
      }
    ];
    models.Lead.findOne = async () => null;
    models.Lead.create = async (p: any) => {
      createdLead = { ...p, save: async () => {} };
      return createdLead;
    };
    models.Deal.findOne = async () => null;
    models.PipelineStage.findOne = async () => ({ id: "stage-1" });
    models.User.findOne = async () => ({ id: "mgr-1" });
    models.Activity.create = async (p: any) => p;
    models.Task.create = async (p: any) => p;
    models.Deal.create = async (p: any) => {
      createdDeal = p;
      return p;
    };
    models.Quote.create = async (p: any) => {
      createdQuote = p;
      return p;
    };
    models.QuoteLineItem.create = async (p: any) => p;
    models.Notification.create = async (p: any) => {
      createdNotif = p;
      return p;
    };

    try {
      const cat = await getPublicStorefrontCatalog();
      assert.equal(cat.products.length, 1);
      assert.deepEqual(cat.categories, ["Borewell & Water Treatment"]);
      assert.equal(cat.products[0].description, "Unit: running ft");
      assert.equal((cat.products[0] as any).internalCost, undefined);

      const submitted = await submitPublicCatalogQuote({
        fullName: "Nadia Al-Harbi",
        email: "nadia@siteops.sa",
        company: "SiteOps Contracting",
        phone: "+966501112233",
        preferredContact: "whatsapp",
        selectedItems: [{ productId: "prod-bw-1", quantity: 10 }]
      });

      assert.equal(submitted.success, true);
      assert.equal(submitted.dealCreated, true);
      assert.equal(submitted.quoteCreated, true);
      assert.match(String(submitted.quoteNumber || ""), /^Q-CMP-/);
      assert.equal(submitted.receiptEmailSent, true);
      assert.equal(submitted.estimatedTotal, 1200);
      assert.equal(createdLead.email, "nadia@siteops.sa");
      assert.equal(createdDeal.sourceType, "PUBLIC_CATALOG");
      assert.equal(createdQuote.status, "Draft");
      assert.ok(createdNotif.title.includes("Nadia Al-Harbi"));
    } finally {
      models.PriceBookEntry.findAll = origPriceBookFindAll;
      models.Lead.findOne = origLeadFindOne;
      models.Lead.create = origLeadCreate;
      models.Deal.findOne = origDealFindOne;
      models.PipelineStage.findOne = origStageFindOne;
      models.User.findOne = origUserFindOne;
      models.Activity.create = origActCreate;
      models.Task.create = origTaskCreate;
      models.Deal.create = origDealCreate;
      models.Quote.create = origQuoteCreate;
      models.QuoteLineItem.create = origQuoteLineCreate;
      models.Notification.create = origNotifCreate;
    }
  });

  test("priceBookMeta preserves existing segmentPricing and filters hidden items out of /catalog", async () => {
    const merged = mergePriceBookStorefrontMeta(
      JSON.stringify({ enterprise: 9000 }),
      { imageUrl: "https://cdn.example.com/cabin.jpg", showOnStorefront: false }
    );
    const parsedBack = JSON.parse(merged);
    assert.equal(parsedBack.enterprise, 9000);
    const extracted = extractPriceBookStorefrontMeta({ segmentPricing: merged });
    assert.equal(extracted.imageUrl, "https://cdn.example.com/cabin.jpg");
    assert.equal(extracted.showOnStorefront, false);

    const models = sequelize.models as any;
    const origFindAll = models.PriceBookEntry.findAll;
    models.PriceBookEntry.findAll = async () => [
      {
        id: "pub-1",
        sku: "PUB-1",
        name: "Modular Cabin",
        description: "Public cabin",
        category: "Portable Cabins",
        unitPrice: 12000,
        segmentPricing: mergePriceBookStorefrontMeta("{}", {
          imageUrl: "/api/v1/campaign-assets/cabin.png",
          showOnStorefront: true
        }),
        toJSON() {
          return { ...this };
        }
      },
      {
        id: "int-1",
        sku: "INT-1",
        name: "Internal Engineering Fee",
        description: "Back office",
        category: "AI Addons",
        unitPrice: 500,
        segmentPricing: mergePriceBookStorefrontMeta("{}", { showOnStorefront: false }),
        toJSON() {
          return { ...this };
        }
      }
    ];
    try {
      const cat = await getPublicStorefrontCatalog();
      assert.equal(cat.products.length, 1);
      assert.equal(cat.products[0].id, "pub-1");
      assert.equal(cat.products[0].imageUrl, "/api/v1/campaign-assets/cabin.png");
      assert.deepEqual(cat.categories, ["Portable Cabins"]);
    } finally {
      models.PriceBookEntry.findAll = origFindAll;
    }
  });

  test("Campaign Offers tab config powers /c/:code storefront and expires to redirect_url or catalog fallback", async () => {
    const models = sequelize.models as any;
    const origWsFindOne = models.WorkspaceSetting.findOne;
    const origWsCreate = models.WorkspaceSetting.create;
    const origCampFindPk = models.Campaign.findByPk;
    const origCampFindOne = models.Campaign.findOne;
    const origPbFindAll = models.PriceBookEntry.findAll;

    const wsStore = new Map<string, any>();
    models.WorkspaceSetting.findOne = async ({ where }: any) => wsStore.get(where.key) || null;
    models.WorkspaceSetting.create = async (p: any) => {
      const row = {
        ...p,
        async update(patch: any) {
          Object.assign(this, patch);
          return this;
        }
      };
      wsStore.set(p.key, row);
      return row;
    };

    const campRecord: any = {
      id: "camp-slug-1",
      name: "Q4 Modular Sale",
      code: "EM-MODULAR",
      currency: "SAR",
      status: "ACTIVE",
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    };
    models.Campaign.findByPk = async (id: string) => (id === campRecord.id ? campRecord : null);
    models.Campaign.findOne = async () => campRecord;
    models.PriceBookEntry.findAll = async () => [
      {
        id: "prod-mod-1",
        sku: "MOD-1",
        name: "Executive Cabin",
        description: "Insulated office unit",
        category: "Portable Cabins",
        unitPrice: 20000,
        segmentPricing: "{}",
        toJSON() {
          return { ...this };
        }
      }
    ];

    try {
      await saveStorefrontDefaultHeroConfig(
        {
          mediaUrl: "https://cdn.example.com/face-services.mp4",
          posterUrl: "/storefront-hero.jpg"
        },
        "admin-1"
      );

      await saveCampaignOfferConfig(
        campRecord.id,
        {
          enabled: true,
          overrideHeroBanner: false,
          heroBannerUrl: "https://cdn.example.com/hero.jpg",
          heroTitle: "Q4 Cabin Madness",
          expiredBehavior: "redirect_url",
          expiredRedirectUrl: "https://face-website-fawn.vercel.app/quote.html",
          featuredProducts: [{ productId: "prod-mod-1", promoPrice: 16000, promoBadge: "20% OFF" }]
        },
        "admin-1"
      );

      const defaultHeroStore = await getPublicCampaignStorefront("EM-MODULAR");
      assert.equal(defaultHeroStore?.heroBannerUrl, "https://cdn.example.com/face-services.mp4");
      assert.equal(defaultHeroStore?.heroPosterUrl, "/storefront-hero.jpg");

      const publicCat = await getPublicStorefrontCatalog();
      assert.equal(publicCat.heroBannerUrl, "https://cdn.example.com/face-services.mp4");

      const saved = await saveCampaignOfferConfig(
        campRecord.id,
        {
          enabled: true,
          overrideHeroBanner: true,
          heroBannerUrl: "https://cdn.example.com/hero.jpg",
          heroTitle: "Q4 Cabin Madness",
          expiredBehavior: "redirect_url",
          expiredRedirectUrl: "https://face-website-fawn.vercel.app/quote.html",
          featuredProducts: [{ productId: "prod-mod-1", promoPrice: 16000, promoBadge: "20% OFF" }]
        },
        "admin-1"
      );
      assert.equal(saved.featuredProducts.length, 1);

      const loadedCfg = await getCampaignOfferConfig(campRecord.id);
      assert.equal(loadedCfg.heroTitle, "Q4 Cabin Madness");
      assert.equal(loadedCfg.overrideHeroBanner, true);

      const activeStore = await getPublicCampaignStorefront("EM-MODULAR");
      assert.equal(activeStore?.isExpired, false);
      assert.equal(activeStore?.products.length, 1);
      assert.equal(activeStore?.products[0].effectivePrice, 16000);
      assert.equal(activeStore?.products[0].promoBadge, "20% OFF");
      assert.equal(activeStore?.heroBannerUrl, "https://cdn.example.com/hero.jpg");

      // Now expire the campaign
      campRecord.status = "Completed";
      const expiredStore = await getPublicCampaignStorefront("EM-MODULAR");
      assert.equal(expiredStore?.isExpired, true);
      assert.equal(expiredStore?.products.length, 0);
      assert.equal(expiredStore?.expiredBehavior, "redirect_url");
      assert.equal(expiredStore?.expiredRedirectUrl, "https://face-website-fawn.vercel.app/quote.html");
      assert.equal(expiredStore?.catalogProducts?.[0].effectivePrice, 20000);
    } finally {
      models.WorkspaceSetting.findOne = origWsFindOne;
      models.WorkspaceSetting.create = origWsCreate;
      models.Campaign.findByPk = origCampFindPk;
      models.Campaign.findOne = origCampFindOne;
      models.PriceBookEntry.findAll = origPbFindAll;
    }
  });

  test("WhatsApp {{storefrontUrl}} variable and MANUAL_PHONES / EXISTING_CUSTOMERS scopes honor opt-outs", async () => {
    const url = buildCampaignStorefrontPublicUrl("WA-Q4-CABN-FFER");
    const vars = renderWhatsAppTemplateVariables(
      { "1": "{{firstName}}", "2": "{{storefrontUrl}}" },
      { firstName: "Khalid", company: "Desert Ops" },
      "Q4 Cabin Offer",
      url
    );
    assert.equal(vars["1"], "Khalid");
    assert.ok(vars["2"].endsWith("/c/WA-Q4-CABN-FFER"));

    const models = sequelize.models as any;
    const origLeadFindAll = models.Lead.findAll;
    const origAccFindAll = models.Account.findAll;
    const origConFindAll = models.Contact.findAll;

    models.Lead.findAll = async () => [
      {
        id: "lead-opted-out",
        firstName: "Blocked",
        lastName: "User",
        phone: "+966501111111",
        status: "QUALIFIED",
        optedOutWhatsapp: true,
        whatsappConsentStatus: "OPTED_OUT"
      },
      {
        id: "lead-won-cx",
        firstName: "Tariq",
        lastName: "CX",
        phone: "+966502222222",
        status: "WON",
        optedOutWhatsapp: false,
        whatsappConsentStatus: "OPTED_IN"
      },
      {
        id: "lead-pending-consent",
        firstName: "Saud",
        lastName: "Pending",
        phone: "9980929875",
        status: "QUALIFIED",
        optedOutWhatsapp: false,
        whatsappConsentStatus: "PENDING"
      }
    ];
    models.Account.findAll = async () => [
      { id: "acc-1", name: "Saudi Steel Co", primaryContactName: "Nasser Ali", phone: "+966503333333" }
    ];
    models.Contact.findAll = async () => [
      { id: "con-1", accountId: "acc-1", firstName: "Salman", lastName: "Khan", whatsappNumber: "+966501111111" } // should exclude opted-out phone
    ];

    try {
      const manualRes = await computeWhatsAppAudience("camp-1", {
        audienceScope: "MANUAL_PHONES",
        manualPhones: ["+966501111111", "+966504444444", "123", "+966504444444", "9980929875"]
      });
      assert.equal(manualRes.eligibleLeads.length, 2);
      assert.equal(manualRes.eligibleLeads[0].phone, "+966504444444");
      assert.equal(manualRes.eligibleLeads[1].id, null);
      assert.equal(manualRes.eligibleLeads[1].firstName, "Saud");
      assert.equal(manualRes.excludedByReason.optedOut, 1);
      assert.equal(manualRes.excludedByReason.invalidPhone, 1);
      assert.equal(manualRes.excludedByReason.duplicate, 1);

      const cxRes = await computeWhatsAppAudience("camp-1", {
        audienceScope: "EXISTING_CUSTOMERS"
      });
      // Includes WON Lead (+966502222222) and Account (+966503333333), skips Contact matching optedOut Lead (+966501111111)
      assert.equal(cxRes.eligibleLeads.length, 2);
      assert.equal(cxRes.excludedByReason.optedOut, 1);
    } finally {
      models.Lead.findAll = origLeadFindAll;
      models.Account.findAll = origAccFindAll;
      models.Contact.findAll = origConFindAll;
    }
  });

  test("WhatsApp campaign storefront quote sets sourceChannel=WHATSAPP and transitions Lead to CONVERTED", async () => {
    const models = sequelize.models as any;
    const origPriceBookFindAll = models.PriceBookEntry.findAll;
    const origLeadFindOne = models.Lead.findOne;
    const origDealFindOne = models.Deal.findOne;
    const origStageFindOne = models.PipelineStage.findOne;
    const origUserFindOne = models.User.findOne;
    const origActCreate = models.Activity.create;
    const origTaskCreate = models.Task.create;
    const origDealCreate = models.Deal.create;
    const origQuoteCreate = models.Quote.create;
    const origQuoteLineCreate = models.QuoteLineItem.create;
    const origNotifCreate = models.Notification.create;

    const existingLead: any = {
      id: "lead-wa-friend-1",
      firstName: "Swastik",
      lastName: "Inquiry",
      company: "Volvi",
      email: "friend@volvi.sa",
      phone: "6366053479",
      status: "QUALIFIED",
      leadScore: 60,
      temperature: "Warm",
      assignedToId: "rep-1",
      save: async () => existingLead
    };
    let createdDeal: any = null;

    models.PriceBookEntry.findAll = async () => [
      {
        id: "prod-wa-cabin-1",
        sku: "LI-001",
        name: "Portable Cabin Office - Sale",
        category: "Portable Cabins - Sale & Modification",
        unitPrice: 1250,
        segmentPricing: JSON.stringify({ _showOnStorefront: true })
      }
    ];
    models.Lead.findOne = async () => existingLead;
    models.Deal.findOne = async () => null;
    models.PipelineStage.findOne = async () => ({ id: "stage-1" });
    models.User.findOne = async () => ({ id: "rep-1" });
    models.Activity.create = async (p: any) => p;
    models.Task.create = async (p: any) => p;
    models.Deal.create = async (p: any) => {
      createdDeal = p;
      return p;
    };
    models.Quote.create = async (p: any) => p;
    models.QuoteLineItem.create = async (p: any) => p;
    models.Notification.create = async (p: any) => p;

    try {
      const res = await submitPublicCatalogQuote(
        {
          fullName: "Swastik Inquiry",
          email: "friend@volvi.sa",
          company: "Volvi",
          phone: "6366053479",
          preferredContact: "whatsapp",
          selectedItems: [{ productId: "prod-wa-cabin-1", quantity: 10 }]
        },
        {
          campaign: {
            id: "camp-wa-1",
            code: "WA-BG-SHE",
            name: "Cabin Campaign",
            channel: "WhatsApp",
            currency: "SAR",
            endDate: new Date(Date.now() + 7 * 86400 * 1000)
          },
          config: {
            enabled: true,
            expiredBehavior: "catalog_fallback",
            featuredProducts: []
          }
        }
      );

      assert.equal(res.success, true);
      assert.equal(res.dealCreated, true);
      assert.equal(createdDeal.sourceChannel, "WHATSAPP");
      assert.equal(existingLead.status, "CONVERTED");
      assert.equal(existingLead.qualificationData.estimatedValue, 12500);
      assert.ok(String(existingLead.qualificationData.requirement).includes("Portable Cabin Office"));
      assert.ok(String(existingLead.body).includes("Portable Cabin Office"));
    } finally {
      models.PriceBookEntry.findAll = origPriceBookFindAll;
      models.Lead.findOne = origLeadFindOne;
      models.Deal.findOne = origDealFindOne;
      models.PipelineStage.findOne = origStageFindOne;
      models.User.findOne = origUserFindOne;
      models.Activity.create = origActCreate;
      models.Task.create = origTaskCreate;
      models.Deal.create = origDealCreate;
      models.Quote.create = origQuoteCreate;
      models.QuoteLineItem.create = origQuoteLineCreate;
      models.Notification.create = origNotifCreate;
    }
  });
});
