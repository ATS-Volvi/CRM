import { parseManualEmailInput, parseManualPhoneInput } from "../utils/manualAudienceParser";

describe("manualAudienceParser", () => {
  test("parseManualEmailInput handles CSV headers, Name+Email rows, multi-email lines, and invalid rows", () => {
    const csv = [
      "Full Name, Email",
      "Alex Morgan, alex@acme.sa",
      "Sara Khan <SARA@ACME.SA>",
      "ops@volvi.sa, team@volvi.sa",
      "Alex Duplicate, alex@acme.sa",
      "not-an-email"
    ].join("\n");

    const res = parseManualEmailInput(csv);
    expect(res.emails).toEqual([
      "alex@acme.sa",
      "SARA@ACME.SA",
      "ops@volvi.sa",
      "team@volvi.sa"
    ]);
    expect(res.namesByKey["alex@acme.sa"]).toBe("Alex Morgan");
    expect(res.namesByKey["sara@acme.sa"]).toBe("Sara Khan");
    expect(res.invalidLines).toEqual(["not-an-email"]);
  });

  test("parseManualPhoneInput handles CSV headers, Name+Phone rows, ISO date skipping, and invalid rows", () => {
    const csv = [
      "Name, Phone",
      "Sara Ahmed, +966501112233",
      "Omar, 966554445566",
      "2026-12-14",
      "+966 50 111 2233",
      "bad-phone-123"
    ].join("\n");

    const res = parseManualPhoneInput(csv);
    expect(res.phones).toEqual(["+966501112233", "+966554445566"]);
    expect(res.namesByKey["966501112233"]).toBe("Sara Ahmed");
    expect(res.namesByKey["966554445566"]).toBe("Omar");
    expect(res.invalidLines).toEqual(["bad-phone-123"]);
  });
});
