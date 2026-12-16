import request from "supertest";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { createServer } from "../../server";
import { sequelize } from "@nexus-crm/database";
import { getUploadRoot } from "../../src/services/fileStorage";
import { mergePriceBookStorefrontMeta } from "../../src/utils/priceBookMeta";
import { createSignedOfferToken } from "../../src/services/campaignMessageService";

const app = createServer();

describe("E2E: Campaign Storefront, Hero Video Range Streaming, Overrides & Quote Bag Flow", () => {
  let adminToken = "";
  let adminId = "";
  let campaignId = "";
  let publicProductId = "";
  let hiddenProductId = "";
  const uploadedFiles: string[] = [];

  beforeAll(async () => {
    const models = sequelize.models as any;
    adminId = crypto.randomUUID();
    await models.User.create({
      id: adminId,
      name: "Storefront E2E Admin",
      email: "storefront-e2e@face.sa",
      password: "hashed-password",
      role: "admin"
    });
    adminToken = jwt.sign(
      { id: adminId, email: "storefront-e2e@face.sa", role: "admin" },
      process.env.JWT_SECRET || "default_secret"
    );

    campaignId = crypto.randomUUID();
    await models.Campaign.create({
      id: campaignId,
      name: "Q4 Industrial Cabin Push",
      code: "WA-E2E-CABIN",
      channel: "WhatsApp",
      status: "ACTIVE",
      currency: "SAR",
      budget: 50000,
      endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });

    publicProductId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: publicProductId,
      sku: "CAB-E2E-01",
      name: "20ft Modular Office Cabin",
      description: "Insulated steel cabin",
      category: "Portable Cabins",
      unitPrice: 18000,
      internalCost: 9000,
      isActive: true,
      segmentPricing: mergePriceBookStorefrontMeta("{}", {
        imageUrl: "/api/v1/campaign-assets/sample.png",
        showOnStorefront: true
      })
    });

    hiddenProductId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: hiddenProductId,
      sku: "INT-E2E-99",
      name: "Internal Site Survey Retainer",
      description: "Internal engineering fee",
      category: "Internal Ops",
      unitPrice: 2500,
      internalCost: 1200,
      isActive: true,
      segmentPricing: mergePriceBookStorefrontMeta("{}", {
        showOnStorefront: false
      })
    });
  });

  afterAll(async () => {
    for (const filename of uploadedFiles) {
      try {
        const p = path.join(getUploadRoot(), "campaign-assets", filename);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {}
    }
  });

  it("1. /api/v1/price-book filters SQLite ?isActive=true&storefront=true and /public/catalog hides internal items", async () => {
    const adminPb = await request(app)
      .get("/api/v1/price-book?isActive=true&storefront=true")
      .set("Authorization", `Bearer ${adminToken}`);
    expect(adminPb.status).toBe(200);
    expect(adminPb.body.map((p: any) => p.id)).toEqual([publicProductId]);

    const pubCatalog = await request(app).get("/api/v1/public/catalog");
    expect(pubCatalog.status).toBe(200);
    expect(pubCatalog.body.products.length).toBe(1);
    expect(pubCatalog.body.products[0].id).toBe(publicProductId);
    expect(pubCatalog.body.products[0].internalCost).toBeUndefined();
    expect(pubCatalog.body.heroBannerUrl).toBeNull();
    expect(pubCatalog.body.heroPosterUrl).toBe("/storefront-hero.jpg");
  });

  it("2. Uploads MP4 video, streams 206 Partial Content Range requests, and sets global default hero", async () => {
    const fakeMp4Payload = Buffer.from("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ", "utf8");
    const uploadRes = await request(app)
      .post("/api/v1/storefront/upload-hero-media")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", fakeMp4Payload, {
        filename: "face-industrial.mp4",
        contentType: "video/mp4"
      });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.relativeUrl).toMatch(/^\/api\/v1\/campaign-assets\/[a-f0-9-]+\.mp4$/i);
    uploadedFiles.push(uploadRes.body.filename);

    // Verify Safari/browser byte-range streaming (206 Partial Content)
    const rangeRes = await request(app)
      .get(uploadRes.body.relativeUrl)
      .set("Range", "bytes=0-9");
    expect(rangeRes.status).toBe(206);
    expect(rangeRes.headers["accept-ranges"]).toBe("bytes");
    expect(rangeRes.headers["content-range"]).toBe(`bytes 0-9/${fakeMp4Payload.length}`);
    expect(rangeRes.headers["content-type"]).toContain("video/mp4");

    // Save as global workspace default hero video
    const saveDefaultRes = await request(app)
      .put("/api/v1/storefront/default-hero")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ mediaUrl: uploadRes.body.relativeUrl, posterUrl: "/storefront-hero.jpg" });
    expect(saveDefaultRes.status).toBe(200);
    expect(saveDefaultRes.body.mediaUrl).toBe(uploadRes.body.relativeUrl);

    // Public catalog and campaign storefront without override inherit default video
    const pubStore = await request(app).get("/api/v1/public/campaign/WA-E2E-CABIN");
    expect(pubStore.status).toBe(200);
    expect(pubStore.body.heroBannerUrl).toBe(uploadRes.body.relativeUrl);
    expect(pubStore.body.heroPosterUrl).toBe("/storefront-hero.jpg");
  });

  it("3. Overrides campaign hero with a custom poster image and configures featured promo pricing", async () => {
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const posterUpload = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/messages/upload-asset`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", fakePng, {
        filename: "cabin-poster.png",
        contentType: "image/png"
      });
    expect(posterUpload.status).toBe(201);
    uploadedFiles.push(posterUpload.body.filename);

    // First verify overrideHeroBanner=false keeps default video even when heroBannerUrl is supplied
    await request(app)
      .put(`/api/v1/campaigns/${campaignId}/offers`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        enabled: true,
        overrideHeroBanner: false,
        heroBannerUrl: posterUpload.body.relativeUrl,
        featuredProducts: [
          { productId: publicProductId, promoPrice: 14500, promoBadge: "20% OFF" }
        ]
      });

    const unoverridden = await request(app).get("/api/v1/public/campaign/WA-E2E-CABIN");
    expect(unoverridden.status).toBe(200);
    expect(unoverridden.body.heroBannerUrl).toMatch(/\.mp4$/);

    // Now enable overrideHeroBanner=true -> poster image overwrites default video for this campaign
    const saveCfg = await request(app)
      .put(`/api/v1/campaigns/${campaignId}/offers`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        enabled: true,
        overrideHeroBanner: true,
        heroBannerUrl: posterUpload.body.relativeUrl,
        heroTitle: "Q4 Modular Cabin Showcase",
        expiredBehavior: "catalog_fallback",
        featuredProducts: [
          { productId: publicProductId, promoPrice: 14500, promoBadge: "20% OFF" }
        ]
      });
    expect(saveCfg.status).toBe(200);

    const storeRes = await request(app).get("/api/v1/public/campaign/WA-E2E-CABIN");
    expect(storeRes.status).toBe(200);
    expect(storeRes.body.heroBannerUrl).toBe(posterUpload.body.relativeUrl);
    expect(storeRes.body.heroTitle).toBe("Q4 Modular Cabin Showcase");
    expect(storeRes.body.products.length).toBe(1);
    expect(storeRes.body.products[0].effectivePrice).toBe(14500);
    expect(storeRes.body.products[0].promoBadge).toBe("20% OFF");
  });

  it("4. Submitting Quote Bag creates Lead, OPEN Deal, Draft Quote Q-CMP-*, Task, Notification & receipt flag", async () => {
    const submitRes = await request(app)
      .post("/api/v1/public/campaign/WA-E2E-CABIN/quote")
      .send({
        fullName: "Tariq Al-Otaibi",
        email: "tariq.e2e@arabiacontracting.sa",
        company: "Arabia Contracting Co",
        phone: "+966509998877",
        preferredContact: "whatsapp",
        notes: "Deliver to Jubail Industrial City",
        selectedItems: [{ productId: publicProductId, quantity: 3 }]
      });

    expect(submitRes.status).toBe(200);
    expect(submitRes.body.success).toBe(true);
    expect(submitRes.body.dealCreated).toBe(true);
    expect(submitRes.body.quoteCreated).toBe(true);
    expect(submitRes.body.taskCreated).toBe(true);
    expect(submitRes.body.receiptEmailSent).toBe(true);
    expect(submitRes.body.quoteNumber).toMatch(/^Q-CMP-/);
    expect(submitRes.body.estimatedTotal).toBe(43500); // 3 * 14,500

    const models = sequelize.models as any;
    const lead = await models.Lead.findOne({ where: { email: "tariq.e2e@arabiacontracting.sa" } });
    expect(lead).toBeTruthy();
    expect(lead.campaignId).toBe(campaignId);
    expect(lead.temperature).toBe("Hot");

    const deal = await models.Deal.findOne({ where: { leadId: lead.id } });
    expect(deal).toBeTruthy();
    expect(deal.status).toBe("OPEN");
    expect(Number(deal.amount)).toBe(43500);
    expect(deal.campaignId).toBe(campaignId);

    const quote = await models.Quote.findOne({ where: { dealId: deal.id } });
    expect(quote).toBeTruthy();
    expect(quote.quoteNumber).toBe(submitRes.body.quoteNumber);
    expect(quote.status).toBe("Draft");
    expect(Number(quote.totalAmount)).toBe(43500);

    const lineItems = await models.QuoteLineItem.findAll({ where: { quoteId: quote.id } });
    expect(lineItems.length).toBe(1);
    expect(Number(lineItems[0].quantity)).toBe(3);
    expect(Number(lineItems[0].unitPrice)).toBe(14500);

    const task = await models.Task.findOne({ where: { leadId: lead.id } });
    expect(task).toBeTruthy();
    expect(task.priority).toBe("High");

    const notif = await models.Notification.findOne({ where: { entityId: lead.id } });
    expect(notif).toBeTruthy();
    expect(notif.severity).toBe("ACTION_REQUIRED");
  });

  it("5. Email offer token /offer/:token keeps promo while active, drops discounts when campaign expires", async () => {
    const models = sequelize.models as any;
    const recipientToken = createSignedOfferToken({
      r: crypto.randomUUID(),
      c: campaignId,
      cn: "Q4 Industrial Cabin Push",
      cc: "WA-E2E-CABIN",
      e: "vip.cx@sabic-partner.sa",
      fn: "Faisal",
      ln: "Al-Mansoor",
      co: "Jubail Steel Fabrication"
    });

    const activeOffer = await request(app).get(`/api/v1/public/offer/${recipientToken}`);
    expect(activeOffer.status).toBe(200);
    expect(activeOffer.body.isExpired).toBe(false);
    expect(activeOffer.body.products[0].effectivePrice).toBe(14500);

    // Expire campaign
    await models.Campaign.update({ status: "Completed" }, { where: { id: campaignId } });

    const expiredOffer = await request(app).get(`/api/v1/public/offer/${recipientToken}`);
    expect(expiredOffer.status).toBe(200);
    expect(expiredOffer.body.isExpired).toBe(true);
    expect(expiredOffer.body.products).toEqual([]);
    expect(expiredOffer.body.catalogProducts[0].effectivePrice).toBe(18000);

    // Submitting against expired campaign refuses promo pricing and charges standard 18,000/unit
    const confirmExpired = await request(app)
      .post(`/api/v1/public/offer/${recipientToken}/confirm`)
      .send({
        preferredContact: "email",
        selectedItems: [{ productId: publicProductId, quantity: 2 }]
      });
    expect(confirmExpired.status).toBe(200);
    expect(confirmExpired.body.estimatedTotal).toBe(36000);
    expect(confirmExpired.body.quoteNumber).toMatch(/^Q-CMP-/);
  });

  it("6. Submitting from tracked /c/:code?utm_source=instagram&utm_content=CREATIVE_1 attributes Deal and Lead to the matching Ad", async () => {
    const models = sequelize.models as any;
    await models.Campaign.update({ status: "ACTIVE" }, { where: { id: campaignId } });
    const ad = await models.CampaignAd.create({
      id: crypto.randomUUID(),
      campaignId,
      name: "Instagram Cabin Story 1",
      externalId: "CABIN_REEL_1",
      platform: "Instagram",
      creativeType: "Story / Video",
      status: "ACTIVE"
    });

    const res = await request(app)
      .post("/api/v1/public/campaign/WA-E2E-CABIN/quote")
      .send({
        fullName: "Omar Al-Qahtani",
        email: "omar.ig@easternbuild.sa",
        company: "Eastern Build Contractors",
        phone: "+966507776655",
        preferredContact: "phone",
        utmSource: "instagram",
        utmMedium: "paid_social",
        utmContent: "CABIN_REEL_1",
        selectedItems: [{ productId: publicProductId, quantity: 1 }]
      });

    expect(res.status).toBe(200);
    expect(res.body.dealCreated).toBe(true);

    const lead = await models.Lead.findOne({ where: { email: "omar.ig@easternbuild.sa" } });
    expect(lead).toBeTruthy();
    const deal = await models.Deal.findOne({ where: { leadId: lead.id } });
    expect(deal).toBeTruthy();
    expect(deal.adId).toBe(ad.id);
    expect(deal.sourceChannel).toBe("INSTAGRAM");
  });

  it("7. Security & adversarial QA: auth checks, XSS URL sanitization, Range edge cases, and line-item consolidation", async () => {
    const models = sequelize.models as any;

    // 7A. Admin endpoints reject unauthenticated requests
    const unauthRes = await request(app)
      .put("/api/v1/storefront/default-hero")
      .send({ mediaUrl: "https://evil.example.com/x.mp4" });
    expect(unauthRes.status).toBe(401);

    // 7B. Rejects unsafe javascript: / protocol-relative media URLs
    const badDefault = await request(app)
      .put("/api/v1/storefront/default-hero")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ mediaUrl: "javascript:alert(1)", posterUrl: "//evil.com/x.jpg" });
    expect(badDefault.status).toBe(200);
    expect(badDefault.body.mediaUrl).toBeNull();
    expect(badDefault.body.posterUrl).toBe("/storefront-hero.jpg");

    const badOverride = await request(app)
      .put(`/api/v1/campaigns/${campaignId}/offers`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ overrideHeroBanner: true, heroBannerUrl: "javascript:alert(document.cookie)" });
    expect(badOverride.status).toBe(200);
    expect(badOverride.body.config.heroBannerUrl).toBeNull();

    // 7C. Rejects malformed/oversized non-MP4 asset uploads cleanly
    const badMime = await request(app)
      .post("/api/v1/storefront/upload-hero-media")
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", Buffer.from("<script>alert(1)</script>"), {
        filename: "xss.html",
        contentType: "text/html"
      });
    expect(badMime.status).toBe(400);

    // 7D. Suffix Range & invalid Range handling on uploaded MP4
    const mp4Name = uploadedFiles.find((f) => f.endsWith(".mp4"));
    if (mp4Name) {
      const suffixRes = await request(app)
        .get(`/api/v1/campaign-assets/${mp4Name}`)
        .set("Range", "bytes=-6");
      expect(suffixRes.status).toBe(206);
      expect(suffixRes.headers["content-range"]).toMatch(/^bytes \d+-\d+\/36$/);

      const badRangeRes = await request(app)
        .get(`/api/v1/campaign-assets/${mp4Name}`)
        .set("Range", "bytes=99999-100000");
      expect(badRangeRes.status).toBe(416);

      const emptyRangeRes = await request(app)
        .get(`/api/v1/campaign-assets/${mp4Name}`)
        .set("Range", "bytes=-");
      expect(emptyRangeRes.status).toBe(416);
    }

    // 7E. Duplicate productIds & negative quantities consolidate cleanly into a single QuoteLineItem
    const dupRes = await request(app)
      .post("/api/v1/public/catalog/quote")
      .send({
        fullName: "Edge Tester",
        email: "edge.qa@saudibuild.sa",
        selectedItems: [
          { productId: publicProductId, quantity: 2 },
          { productId: publicProductId, quantity: -5 },
          { productId: hiddenProductId, quantity: 10 } // inactive/hidden or unknown should skip cleanly if valid
        ]
      });
    expect(dupRes.status).toBe(200);
    // 2 + 1 (negative clamped to 1) = 3 * 18,000 + hidden (if active) -> check publicProductId consolidated to 1 line item of qty 3
    const edgeLead = await models.Lead.findOne({ where: { email: "edge.qa@saudibuild.sa" } });
    const edgeDeal = await models.Deal.findOne({ where: { leadId: edgeLead.id } });
    const edgeQuote = await models.Quote.findOne({ where: { dealId: edgeDeal.id } });
    const edgeLines = await models.QuoteLineItem.findAll({
      where: { quoteId: edgeQuote.id, productId: publicProductId }
    });
    expect(edgeLines.length).toBe(1);
    expect(Number(edgeLines[0].quantity)).toBe(3);

    // 7F. Single-word fullName ("saud") should not append "Inquiry" to Deal title & rewriteLocalhostUrl / RENDER_EXTERNAL_URL resolve cleanly
    const singleRes = await request(app)
      .post("/api/v1/public/catalog/quote")
      .send({
        fullName: "saud",
        email: "saud.single@volvitech.sa",
        selectedItems: [{ productId: publicProductId, quantity: 1 }]
      });
    expect(singleRes.status).toBe(200);
    const singleLead = await models.Lead.findOne({ where: { email: "saud.single@volvitech.sa" } });
    const singleDeal = await models.Deal.findOne({ where: { leadId: singleLead.id } });
    expect(String(singleDeal.title || "")).not.toContain("Inquiry");

    const { rewriteLocalhostUrl, buildCampaignStorefrontPublicUrl } = require("../../src/services/campaignMessageService");
    expect(rewriteLocalhostUrl("http://localhost:5173/c/WA-Q4", "https://crm-k8g4.onrender.com", "https://crm-k8g4.onrender.com"))
      .toBe("https://crm-k8g4.onrender.com/c/WA-Q4");
    expect(rewriteLocalhostUrl("http://localhost:5506/api/v1/campaigns/click/1", "http://172.16.20.104:5173", "http://172.16.20.104:5506"))
      .toBe("http://172.16.20.104:5506/api/v1/campaigns/click/1");

    const prevBase = process.env.BASE_URL;
    const prevFrontend = process.env.FRONTEND_URL;
    const prevRender = process.env.RENDER_EXTERNAL_URL;
    try {
      delete process.env.BASE_URL;
      delete process.env.FRONTEND_URL;
      process.env.RENDER_EXTERNAL_URL = "https://crm-k8g4.onrender.com";
      expect(buildCampaignStorefrontPublicUrl("WA-Q4")).toBe("https://crm-k8g4.onrender.com/c/WA-Q4");
    } finally {
      if (prevBase !== undefined) process.env.BASE_URL = prevBase; else delete process.env.BASE_URL;
      if (prevFrontend !== undefined) process.env.FRONTEND_URL = prevFrontend; else delete process.env.FRONTEND_URL;
      if (prevRender !== undefined) process.env.RENDER_EXTERNAL_URL = prevRender; else delete process.env.RENDER_EXTERNAL_URL;
    }

    // 7G. Category default photos inherit cleanly for items without individual imageUrl, sanitize XSS URLs, and preserve item overrides
    const catPhotoProductId = crypto.randomUUID();
    await models.PriceBookEntry.create({
      id: catPhotoProductId,
      sku: "CAB-NOIMG-1",
      name: "Unphotographed Cabin",
      category: "Cabins",
      unitPrice: 12000,
      isActive: true
    });
    const catImgRes = await request(app)
      .put("/api/v1/price-book/category-images")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        categoryImages: {
          Cabins: "https://cdn.example.com/cabins-default.jpg",
          UnsafeCat: "javascript:alert(1)"
        }
      });
    expect(catImgRes.status).toBe(200);
    expect(catImgRes.body.categoryImages.Cabins).toBe("https://cdn.example.com/cabins-default.jpg");
    expect(catImgRes.body.categoryImages["Portable Cabins / Site Cabins"]).toBe("/catalog-categories/cabins.jpg");
    expect(catImgRes.body.categoryImages.UnsafeCat).toBeUndefined();

    const catalogAfterCatImg = await request(app).get("/api/v1/public/catalog");
    expect(catalogAfterCatImg.status).toBe(200);
    const inheritedItem = catalogAfterCatImg.body.products.find((p: any) => p.id === catPhotoProductId);
    const overriddenItem = catalogAfterCatImg.body.products.find((p: any) => p.id === publicProductId);
    expect(inheritedItem?.imageUrl).toBe("https://cdn.example.com/cabins-default.jpg");
    expect(overriddenItem?.imageUrl).toBe("/api/v1/campaign-assets/sample.png");
  });

  it("8. Campaign hero video override supports generic MIME extensions, Content-Length on full GET, and media-src CSP", async () => {
    const mockMovBytes = Buffer.from("ftypqt  00001111222233334444", "utf8");
    const uploadRes = await request(app)
      .post(`/api/v1/campaigns/${campaignId}/messages/upload-asset`)
      .set("Authorization", `Bearer ${adminToken}`)
      .attach("file", mockMovBytes, {
        filename: "site-showcase.m4v",
        contentType: "application/octet-stream"
      });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.relativeUrl).toMatch(/^\/api\/v1\/campaign-assets\/[a-f0-9-]+\.mp4$/i);
    expect(uploadRes.body.contentType).toBe("video/mp4");
    uploadedFiles.push(uploadRes.body.filename);

    // Non-range GET must include Content-Length + Accept-Ranges for Safari playback & allow media-src CSP
    const fullGet = await request(app).get(uploadRes.body.relativeUrl);
    expect(fullGet.status).toBe(200);
    expect(fullGet.headers["content-length"]).toBe(String(mockMovBytes.length));
    expect(fullGet.headers["accept-ranges"]).toBe("bytes");
    expect(fullGet.headers["content-security-policy"] || "").toContain("media-src");

    // Override campaign hero with uploaded video and confirm /public/campaign/:code serves it
    const saveOverride = await request(app)
      .put(`/api/v1/campaigns/${campaignId}/offers`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        enabled: true,
        overrideHeroBanner: true,
        heroBannerUrl: uploadRes.body.relativeUrl,
        featuredProducts: [{ productId: publicProductId, promoPrice: 14500, promoBadge: "VIDEO" }]
      });
    expect(saveOverride.status).toBe(200);

    const storeRes = await request(app).get("/api/v1/public/campaign/WA-E2E-CABIN");
    expect(storeRes.status).toBe(200);
    expect(storeRes.body.heroBannerUrl).toBe(uploadRes.body.relativeUrl);
  });
});
