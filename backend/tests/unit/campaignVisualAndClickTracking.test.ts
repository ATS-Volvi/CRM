import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  renderEmailForLead,
  rewriteLinksForClickTracking,
  handleClickTracking,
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
});
