import {
  COUNTRY_DIAL_CODES,
  DEFAULT_COUNTRY_DIAL_CODE,
  formatPhoneWithCountryCode,
  splitPhoneCountryCode
} from "../utils/phoneCountryCodes";

describe("Phone Country Dial Code Helpers", () => {
  test("defaults to Saudi Arabia (+966) and lists GCC + major countries", () => {
    expect(DEFAULT_COUNTRY_DIAL_CODE).toBe("+966");
    expect(COUNTRY_DIAL_CODES.some((c) => c.iso === "SA" && c.dialCode === "+966")).toBe(true);
    expect(COUNTRY_DIAL_CODES.some((c) => c.iso === "IN" && c.dialCode === "+91")).toBe(true);
    expect(COUNTRY_DIAL_CODES.some((c) => c.iso === "AE" && c.dialCode === "+971")).toBe(true);
  });

  test("combines dial code with local digits and strips leading trunk zero", () => {
    expect(formatPhoneWithCountryCode("+966", "050 123 4567")).toBe("+966501234567");
    expect(formatPhoneWithCountryCode("+91", "8073057205")).toBe("+918073057205");
    expect(formatPhoneWithCountryCode("+971", "055-987-6543")).toBe("+971559876543");
  });

  test("preserves explicit international '+' or '00' prefix without double-prefixing", () => {
    expect(formatPhoneWithCountryCode("+966", "+91 8073057205")).toBe("+918073057205");
    expect(formatPhoneWithCountryCode("+966", "00918073057205")).toBe("+918073057205");
    expect(formatPhoneWithCountryCode("+966", "   ")).toBe("");
  });

  test("splits pre-filled international phone strings cleanly into dialCode and localPhone", () => {
    expect(splitPhoneCountryCode("+918073057205")).toEqual({
      dialCode: "+91",
      localPhone: "8073057205"
    });
    expect(splitPhoneCountryCode("+966 50 123 4567")).toEqual({
      dialCode: "+966",
      localPhone: "501234567"
    });
    expect(splitPhoneCountryCode("")).toEqual({
      dialCode: "+966",
      localPhone: ""
    });
  });
});
