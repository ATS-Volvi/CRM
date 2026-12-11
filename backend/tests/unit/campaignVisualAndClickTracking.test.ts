import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  renderEmailForLead,
  rewriteLinksForClickTracking,
  handleClickTracking,
  buildPersonalizedRedirectUrl,
  getCampaignEmailLogoAttachments
} from "../../src/services/campaignMessageService";

describe("Visual Poster Campaigns & Click Tracking", () => {
  it("renders full-bleed visual poster HTML cleanly without legacy white-card wrapper and rewrites clickable links", () => {
    const visualHtml = `<!DOCTYPE html>
<html lang="en" data-nexus-visual="true">
<body>
  <!-- NEXUS_EMAIL_BUILDER_V1:eyJ0aGVtZSI6ImRhcmtfcHJvbW8ifQ== -->
  <a href="https://thesouledstore.com/sale"><img src="https://crm-k8g4.onrender.com/api/v1/campaign-assets/poster.png" /></a>
  <p>Hi {{firstName}} at {{company}}</p>
  <a href="{{unsubscribeUrl}}">Unsubscribe</a>
</body>
</html>`;

    const rendered = renderEmailForLead(
      visualHtml,
      { id: "lead-123", firstName: "Lester", company: "Lester Org" },
      "Black Friday",
      "rcpt-999"
    );

    assert.ok(!rendered.includes("NEXUS_EMAIL_BUILDER_V1"), "Should strip editor metadata comment");
    assert.ok(!rendered.includes("123 Tech Corridor"), "Should not wrap visual document in legacy Dubai template");
    assert.ok(rendered.includes("Hi Lester at Lester Org"), "Should personalize lead fields");
    assert.ok(
      rendered.includes("/api/v1/campaign-messages/click/rcpt-999?url=https%3A%2F%2Fthesouledstore.com%2Fsale"),
      "Should rewrite clickable poster URL through click tracker"
    );
    assert.ok(
      rendered.includes('href="http://localhost:5506/api/v1/leads/unsubscribe/lead-123"'),
      "Should resolve unsubscribeUrl without wrapping in click tracker"
    );
    assert.ok(
      rendered.includes("/api/v1/campaign-messages/track/rcpt-999"),
      "Should append open-tracking pixel"
    );
  });

  it("keeps legacy plain HTML fragments wrapped in base template with zero regression", () => {
    const legacyHtml = `<p>Hello {{firstName}}, check out <a href="https://example.com/offer">our offer</a>.</p>`;
    const rendered = renderEmailForLead(
      legacyHtml,
      { id: "lead-456", firstName: "Swastik", company: "Swastik Corp" },
      "Q4 Promo",
      "rcpt-456"
    );

    assert.ok(rendered.includes("Hello Swastik"), "Should personalize legacy HTML");
    assert.ok(rendered.includes("Unsubscribe here"), "Should retain legacy base template footer");
    assert.ok(
      rendered.includes("/api/v1/campaign-messages/click/rcpt-456?url=https%3A%2F%2Fexample.com%2Foffer"),
      "Should also track links in legacy HTML"
    );
  });

  it("does not double-wrap already tracked or unsubscribe links", () => {
    const html = `<a href="https://crm.test/api/v1/leads/unsubscribe/abc">Unsub</a><a href="mailto:test@example.com">Mail</a>`;
    const out = rewriteLinksForClickTracking(html, "rcpt-1", "https://crm.test");
    assert.equal(out, html);
  });

  it("blocks unsafe javascript: redirect URLs in handleClickTracking", async () => {
    const res = await handleClickTracking("", "javascript:alert(1)");
    assert.equal(res.redirectUrl, null);
  });

  it("allows valid https destination URLs in handleClickTracking", async () => {
    const res = await handleClickTracking("", "https://thesouledstore.com/men-topwear?ref=bf");
    assert.equal(res.redirectUrl, "https://thesouledstore.com/men-topwear?ref=bf");
  });

  it("resolves {{faceLogoLightUrl}} and {{faceLogoDarkUrl}} to CID attachments on localhost and transparent PNG URLs on production", () => {
    const prevBase = process.env.BASE_URL;
    try {
      process.env.BASE_URL = "http://localhost:5506";
      const localHtml = renderEmailForLead(
        `<html data-nexus-visual="true"><body><img src="{{faceLogoLightUrl}}" /><img src="{{faceLogoDarkUrl}}" /></body></html>`,
        { id: "lead-1", firstName: "Alex" },
        "Promo",
        ""
      );
      assert.ok(localHtml.includes('src="cid:face-logo@nexus"'), "Localhost should use CID inline light logo");
      assert.ok(localHtml.includes('src="cid:face-logo-dark@nexus"'), "Localhost should use CID inline dark logo");
      const attachments = getCampaignEmailLogoAttachments(localHtml);
      assert.ok(
        attachments &&
          attachments.length === 2 &&
          attachments[0].cid === "face-logo@nexus" &&
          attachments[1].cid === "face-logo-dark@nexus",
        "Should resolve both face-logo.png and face-logo-dark.png on disk"
      );

      process.env.BASE_URL = "https://crm-k8g4.onrender.com";
      const prodHtml = renderEmailForLead(
        `<html data-nexus-visual="true"><body><img src="{{faceLogoLightUrl}}" /><img src="{{faceLogoDarkUrl}}" /></body></html>`,
        { id: "lead-1", firstName: "Alex" },
        "Promo",
        ""
      );
      assert.ok(prodHtml.includes('src="https://crm-k8g4.onrender.com/static/face-logo.png"'), "Production should use public transparent light PNG URL");
      assert.ok(prodHtml.includes('src="https://crm-k8g4.onrender.com/static/face-logo-dark.png"'), "Production should use public transparent dark PNG URL");
      assert.equal(getCampaignEmailLogoAttachments(prodHtml), undefined, "Production should not attach redundant CID files");
    } finally {
      if (prevBase === undefined) delete process.env.BASE_URL;
      else process.env.BASE_URL = prevBase;
    }
  });

  it("preserves per-slice interest tags in rewriteLinksForClickTracking and prefills quote/WhatsApp redirect URLs cleanly", () => {
    const html = `<a href="https://face-website-fawn.vercel.app/quote.html" data-nexus-tag="Porta Cabins"><img src="slice1.png" /></a>`;
    const rewritten = rewriteLinksForClickTracking(html, "rcpt-slice-1", "https://crm-k8g4.onrender.com");
    assert.ok(
      rewritten.includes("/api/v1/campaign-messages/click/rcpt-slice-1?url=https%3A%2F%2Fface-website-fawn.vercel.app%2Fquote.html&tag=Porta%20Cabins"),
      "Should attach slice tag to click tracking URL"
    );

    const quoteRedirect = buildPersonalizedRedirectUrl(
      "https://face-website-fawn.vercel.app/quote.html",
      { firstName: "Lester", lastName: "Hoax", email: "lester@org.com", phone: "9632217484", company: "Lester Org" },
      { email: "lester@org.com" },
      { code: "BF-2026", name: "Black Friday" },
      "Porta Cabins"
    );
    const parsedQuote = new URL(quoteRedirect);
    assert.equal(parsedQuote.searchParams.get("firstName"), "Lester");
    assert.equal(parsedQuote.searchParams.get("email"), "lester@org.com");
    assert.equal(parsedQuote.searchParams.get("company"), "Lester Org");
    assert.equal(parsedQuote.searchParams.get("interest"), "Porta Cabins");
    assert.equal(parsedQuote.searchParams.get("utm_campaign"), "BF-2026");
    assert.equal(parsedQuote.searchParams.get("utm_source"), "email");

    const waRedirect = buildPersonalizedRedirectUrl(
      "https://wa.me/919999999999",
      { firstName: "Lester", company: "Lester Org" },
      null,
      { name: "Black Friday" },
      "Modular Kitchen"
    );
    const parsedWa = new URL(waRedirect);
    assert.ok(parsedWa.searchParams.get("text")?.includes("Modular Kitchen"));
    assert.ok(parsedWa.searchParams.get("text")?.includes("Lester Org"));

    const pdfRedirect = buildPersonalizedRedirectUrl(
      "https://example.com/catalog.pdf",
      { firstName: "Lester", email: "lester@org.com" },
      null,
      { code: "BF-2026" }
    );
    assert.equal(pdfRedirect, "https://example.com/catalog.pdf", "Should not modify direct media/PDF links");
  });

  it("strips empty poster placeholder rows and CID-embeds existing local campaign-assets on localhost", () => {
    const fs = require("fs");
    const path = require("path");
    const { getUploadRoot } = require("../../src/services/fileStorage");
    const assetDir = path.join(getUploadRoot(), "campaign-assets");
    fs.mkdirSync(assetDir, { recursive: true });
    const dummyName = "11111111-1111-1111-1111-111111111111.png";
    const dummyPath = path.join(assetDir, dummyName);
    fs.writeFileSync(dummyPath, Buffer.from("fake-png-bytes"));

    try {
      const html = `<html data-nexus-visual="true"><body><table>
        <!-- NEXUS_EMPTY_POSTER_START -->
        <tr><td>Upload a Canva poster or paste an image URL to preview it here</td></tr>
        <!-- NEXUS_EMPTY_POSTER_END -->
        <tr><td><img src="http://localhost:5506/api/v1/campaign-assets/${dummyName}" /></td></tr>
      </table></body></html>`;

      const rendered = renderEmailForLead(html, { id: "lead-1", firstName: "Lester" }, "Promo", "");
      assert.ok(!rendered.includes("Upload a Canva poster"), "Should strip empty poster placeholder row before send");
      assert.ok(rendered.includes(`src="cid:asset-${dummyName}@nexus"`), "Should convert localhost campaign-asset image to CID");

      const attachments = getCampaignEmailLogoAttachments(rendered);
      assert.ok(
        attachments && attachments.some((a) => a.cid === `asset-${dummyName}@nexus` && a.filename === dummyName),
        "Should attach local campaign asset file via CID"
      );
    } finally {
      if (fs.existsSync(dummyPath)) fs.unlinkSync(dummyPath);
    }
  });

  it("resolves {{storefrontUrl}} and {{campaignCode}} in renderEmailForLead and upgrades /c/:code in test previews", () => {
    const {
      personalizePreviewLinksForTestEmail
    } = require("../../src/services/campaignMessageService");

    const rendered = renderEmailForLead(
      `<html data-nexus-visual="true"><body><a href="{{storefrontUrl}}">Shop {{campaignCode}}</a><a href="http://localhost:5173/c/CABIN-26">Direct</a></body></html>`,
      { id: "lead-9", firstName: "Nadia" },
      "Cabin Drive",
      "rcpt-777",
      {
        baseUrlOverride: "https://crm-k8g4.onrender.com",
        frontendUrlOverride: "https://crm-k8g4.onrender.com",
        campaignCode: "CABIN-26"
      }
    );

    assert.ok(
      rendered.includes(encodeURIComponent("https://crm-k8g4.onrender.com/c/CABIN-26")),
      "Should resolve {{storefrontUrl}} to tracked campaign storefront URL"
    );
    assert.ok(rendered.includes("Shop CABIN-26"), "Should resolve {{campaignCode}} placeholder");

    const previewOut = personalizePreviewLinksForTestEmail(
      `<a href="https://crm-k8g4.onrender.com/c/CABIN-26" data-nexus-tag="Cabins">Open Storefront</a>`,
      { id: "preview", firstName: "Alex", lastName: "Morgan", company: "Acme Corp" },
      "preview@acme.com",
      { id: "camp-9", code: "CABIN-26", name: "Cabin Drive" }
    );
    assert.ok(
      previewOut.includes("https://crm-k8g4.onrender.com/offer/"),
      "Test email preview should upgrade /c/:code to /offer/:token matching live click tracking"
    );
  });
});
