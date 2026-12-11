export interface CountryDialCodeOption {
  iso: string;
  name: string;
  dialCode: string;
  flag: string;
  placeholder: string;
}

export const COUNTRY_DIAL_CODES: CountryDialCodeOption[] = [
  { iso: "SA", name: "Saudi Arabia", dialCode: "+966", flag: "🇸🇦", placeholder: "50 123 4567" },
  { iso: "AE", name: "United Arab Emirates", dialCode: "+971", flag: "🇦🇪", placeholder: "50 123 4567" },
  { iso: "QA", name: "Qatar", dialCode: "+974", flag: "🇶🇦", placeholder: "5512 3456" },
  { iso: "KW", name: "Kuwait", dialCode: "+965", flag: "🇰🇼", placeholder: "5012 3456" },
  { iso: "BH", name: "Bahrain", dialCode: "+973", flag: "🇧🇭", placeholder: "3612 3456" },
  { iso: "OM", name: "Oman", dialCode: "+968", flag: "🇴🇲", placeholder: "9212 3456" },
  { iso: "IN", name: "India", dialCode: "+91", flag: "🇮🇳", placeholder: "98765 43210" },
  { iso: "PK", name: "Pakistan", dialCode: "+92", flag: "🇵🇰", placeholder: "300 1234567" },
  { iso: "BD", name: "Bangladesh", dialCode: "+880", flag: "🇧🇩", placeholder: "1712 345678" },
  { iso: "PH", name: "Philippines", dialCode: "+63", flag: "🇵🇭", placeholder: "917 123 4567" },
  { iso: "EG", name: "Egypt", dialCode: "+20", flag: "🇪🇬", placeholder: "100 123 4567" },
  { iso: "JO", name: "Jordan", dialCode: "+962", flag: "🇯🇴", placeholder: "79 123 4567" },
  { iso: "LB", name: "Lebanon", dialCode: "+961", flag: "🇱🇧", placeholder: "71 123 456" },
  { iso: "GB", name: "United Kingdom", dialCode: "+44", flag: "🇬🇧", placeholder: "7700 900123" },
  { iso: "US", name: "United States / Canada", dialCode: "+1", flag: "🇺🇸", placeholder: "555 010 9999" },
  { iso: "DE", name: "Germany", dialCode: "+49", flag: "🇩🇪", placeholder: "1512 3456789" },
  { iso: "FR", name: "France", dialCode: "+33", flag: "🇫🇷", placeholder: "6 12 34 56 78" },
  { iso: "TR", name: "Turkey", dialCode: "+90", flag: "🇹🇷", placeholder: "532 123 4567" },
  { iso: "SG", name: "Singapore", dialCode: "+65", flag: "🇸🇬", placeholder: "8123 4567" },
  { iso: "AU", name: "Australia", dialCode: "+61", flag: "🇦🇺", placeholder: "412 345 678" }
];

export const DEFAULT_COUNTRY_DIAL_CODE = "+966";

/**
 * Combines a selected country dial code (e.g. "+966") with the customer's local number input.
 * - Preserves explicit "+..." international numbers pasted by the user without double-prefixing.
 * - Strips leading local trunk "0" (e.g. "050 123 4567" + "+966" -> "+966501234567").
 */
export function formatPhoneWithCountryCode(dialCode: string, rawPhone: string): string {
  const trimmed = String(rawPhone || "").trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("+")) {
    const digits = trimmed.replace(/[^\d]/g, "");
    return digits ? `+${digits}` : "";
  }
  if (trimmed.startsWith("00")) {
    const digits = trimmed.slice(2).replace(/[^\d]/g, "");
    return digits ? `+${digits}` : "";
  }

  const cleanCode = String(dialCode || DEFAULT_COUNTRY_DIAL_CODE).trim();
  const normalizedCode = cleanCode.startsWith("+") ? cleanCode : `+${cleanCode}`;
  const localDigits = trimmed.replace(/[^\d]/g, "").replace(/^0+/, "");
  if (!localDigits) return "";
  return `${normalizedCode}${localDigits}`;
}

/**
 * Splits a pre-filled international phone number (e.g. "+918073057205") into matching dialCode + local part.
 */
export function splitPhoneCountryCode(rawPhone?: string | null): {
  dialCode: string;
  localPhone: string;
} {
  const clean = String(rawPhone || "").trim();
  if (!clean) {
    return { dialCode: DEFAULT_COUNTRY_DIAL_CODE, localPhone: "" };
  }
  const compact = clean.replace(/[\s()-]/g, "");
  // Match longest dial code first so +966 doesn't collide with shorter prefixes
  const sorted = [...COUNTRY_DIAL_CODES].sort(
    (a, b) => b.dialCode.length - a.dialCode.length
  );
  for (const opt of sorted) {
    if (compact.startsWith(opt.dialCode)) {
      return {
        dialCode: opt.dialCode,
        localPhone: compact.slice(opt.dialCode.length)
      };
    }
  }
  return { dialCode: DEFAULT_COUNTRY_DIAL_CODE, localPhone: clean };
}
