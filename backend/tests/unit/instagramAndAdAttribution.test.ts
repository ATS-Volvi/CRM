import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { extractInstagramAttribution } from "../../src/controllers/instagramController";
import { resolveCampaignAndAd } from "../../src/services/attributionService";
import { sequelize } from "@nexus-crm/database";

describe("Instagram Story / Ad Referral Attribution & Ad-Level Resolution", () => {
  test("extracts Meta Click-to-DM referral.ad_id as adName/utmContent without stuffing numeric ID into UUID adId", () => {
    const res = extractInstagramAttribution({
      sender: { id: "user_1" },
      referral: {
        source: "ADS",
        type: "OPEN_THREAD",
        ad_id: "1202109988776655"
      },
      message: { text: "How much for portable cabin?" }
    });

    assert.equal(res.utmSource, "instagram");
    assert.equal(res.utmMedium, "paid_social");
    assert.equal(res.adName, "1202109988776655");
    assert.equal(res.utmContent, "1202109988776655");
    assert.equal(res.adId, undefined);
  });

  test("parses compact ig.me/ManyChat ref format CAMPAIGN__AD_ID cleanly", () => {
    const res = extractInstagramAttribution({
      referral: {
        source: "SHORTLINK",
        ref: "WA-BG-SHE__CABIN_AD_1"
      }
    });

    assert.equal(res.campaignCode, "WA-BG-SHE");
    assert.equal(res.utmCampaign, "WA-BG-SHE");
    assert.equal(res.utmContent, "CABIN_AD_1");
    assert.equal(res.adName, "CABIN_AD_1");
  });

  test("extracts Meta Story Reply reply_to.story.id and tags utmMedium as story", () => {
    const res = extractInstagramAttribution({
      message: {
        text: "Interested in this!",
        reply_to: {
          story: {
            id: "17999111222333444",
            url: "https://scontent.cdninstagram.com/story.jpg"
          }
        }
      }
    });

    assert.equal(res.utmMedium, "story");
    assert.equal(res.storyId, "17999111222333444");
    assert.equal(res.adName, "17999111222333444");
    assert.equal(res.utmContent, "17999111222333444");
  });

  test("extracts Meta Story Mention attachment ID when no text is present", () => {
    const res = extractInstagramAttribution({
      message: {
        attachments: [
          {
            type: "story_mention",
            payload: { id: "18012345678901234", url: "https://cdn.example/mention.mp4" }
          }
        ]
      }
    });

    assert.equal(res.utmMedium, "story");
    assert.equal(res.storyId, "18012345678901234");
    assert.equal(res.utmContent, "18012345678901234");
  });

  test("resolveCampaignAndAd resolves CampaignAd by externalId (CABIN_AD_1) from utmContent", async () => {
    const models = sequelize.models as any;
    const origCampaignFindOne = models.Campaign.findOne;
    const origAdFindOne = models.CampaignAd.findOne;

    models.Campaign.findOne = async () => ({
      id: "camp-uuid-1",
      code: "WA-BG-SHE",
      name: "big shoe"
    });
    models.CampaignAd.findOne = async (opts: any) => {
      assert.equal(opts.where.campaignId, "camp-uuid-1");
      return {
        id: "ad-uuid-cabin-1",
        campaignId: "camp-uuid-1",
        externalId: "CABIN_AD_1",
        name: "Cabin Offer Poster"
      };
    };

    try {
      const resolved = await resolveCampaignAndAd({
        utmCampaign: "WA-BG-SHE",
        utmContent: "CABIN_AD_1"
      });
      assert.equal(resolved.campaignId, "camp-uuid-1");
      assert.equal(resolved.adId, "ad-uuid-cabin-1");
    } finally {
      models.Campaign.findOne = origCampaignFindOne;
      models.CampaignAd.findOne = origAdFindOne;
    }
  });
});
