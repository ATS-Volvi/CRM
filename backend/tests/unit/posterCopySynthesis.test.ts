import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  stripPromptInstructions,
  synthesizePosterCopy
} from "../../src/services/elevenLabsPosterService";

describe("AI Poster Prompt Understanding & Copy Synthesis", () => {
  test("strips conversational command prefixes cleanly without wiping the topic", () => {
    assert.equal(
      stripPromptInstructions("make a poster for hydrojetting training in yard"),
      "hydrojetting training in yard"
    );
    assert.equal(
      stripPromptInstructions("Please create a promotional flyer about modular office cabins (show a clock)"),
      "modular office cabins"
    );
  });

  test("never echoes 'MAKE A POSTER FOR' for hydrojetting training prompt (even with no AI API keys)", async () => {
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.GROQ_API_KEY;

    try {
      const copy = await synthesizePosterCopy(
        "make a poster for hydrojetting training in yard",
        "FACE"
      );

      assert.ok(!copy.headlineLine1.includes("MAKE"));
      assert.ok(!copy.headlineLine2.includes("POSTER"));
      assert.ok(!copy.subheadline.toLowerCase().includes("make a poster"));
      assert.equal(copy.headlineLine1, "HYDROJETTING");
      assert.equal(copy.headlineLine2, "YARD TRAINING");
      assert.equal(copy.visualMotif, "waterjet");
      assert.equal(copy.badgeText, "ON-SITE CERTIFICATION");
      assert.equal(copy.ctaText, "BOOK TRAINING SLOT");
    } finally {
      if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
      if (prevGroq !== undefined) process.env.GROQ_API_KEY = prevGroq;
    }
  });
});
