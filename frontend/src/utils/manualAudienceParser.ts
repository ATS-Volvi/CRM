export interface ParsedManualEmailResult {
  emails: string[];
  namesByKey: Record<string, string>;
  invalidLines: string[];
}

export interface ParsedManualPhoneResult {
  phones: string[];
  namesByKey: Record<string, string>;
  invalidLines: string[];
}

const EMAIL_EXTRACT_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const ISO_DATE_REGEX = /^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/;

const cleanCsvToken = (raw: string): string =>
  raw.trim().replace(/^["']+|["']+$/g, "").trim();

const isHeaderToken = (line: string, kind: "email" | "phone"): boolean => {
  const low = line.toLowerCase();
  if (kind === "email") {
    return /^(full\s*name|first\s*name|name|contact)\s*[,;\t]\s*(email|e-mail|email\s*address)$/.test(
      low
    ) || /^(email|e-mail|email\s*address)$/.test(low);
  }
  return /^(full\s*name|first\s*name|name|contact)\s*[,;\t]\s*(phone|mobile|whatsapp|number)$/.test(
    low
  ) || /^(phone|mobile|whatsapp|phone\s*number|number)$/.test(low);
};

/**
 * Parses pasted emails or CSV rows (`email`, `Name <email>`, or `Name, email`).
 * Extracts unique emails, optional contact names keyed by lowercase email, and invalid lines.
 */
export const parseManualEmailInput = (rawText: string): ParsedManualEmailResult => {
  const seen = new Set<string>();
  const emails: string[] = [];
  const namesByKey: Record<string, string> = {};
  const invalidLines: string[] = [];

  const lines = String(rawText || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine) continue;
    if (isHeaderToken(trimmedLine, "email")) continue;

    const lineMatches = trimmedLine.match(EMAIL_EXTRACT_REGEX) || [];
    if (lineMatches.length === 0) {
      invalidLines.push(trimmedLine);
      continue;
    }

    // Multiple emails on one comma/semicolon-separated line -> extract all without forcing single-name pairing
    if (lineMatches.length > 1) {
      for (const m of lineMatches) {
        const email = m.trim();
        const lower = email.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          emails.push(email);
        }
      }
      continue;
    }

    const email = (lineMatches[0] || "").trim();
    if (!email) {
      invalidLines.push(trimmedLine);
      continue;
    }
    const lower = email.toLowerCase();
    // Try extracting accompanying name (e.g. "Alex Morgan <alex@acme.com>" or "Alex Morgan, alex@acme.com")
    let extractedName = "";
    const angleMatch = trimmedLine.match(/^([^<]+)<[^>]+>$/);
    if (angleMatch) {
      extractedName = cleanCsvToken(angleMatch[1]);
    } else if (/[,;\t]/.test(trimmedLine)) {
      const cells = trimmedLine
        .split(/[,;\t]+/)
        .map(cleanCsvToken)
        .filter(Boolean);
      const nameCandidates = cells.filter(
        (c) => !c.includes("@") && !/^\d+$/.test(c) && !/^(email|contact)$/i.test(c)
      );
      if (nameCandidates.length > 0) {
        extractedName = nameCandidates[0];
      }
    }

    if (!seen.has(lower)) {
      seen.add(lower);
      emails.push(email);
    }
    if (extractedName && !namesByKey[lower]) {
      namesByKey[lower] = extractedName;
    }
  }

  return { emails, namesByKey, invalidLines };
};

/**
 * Parses pasted phone numbers or CSV rows (`+9665...` or `Name, +9665...`).
 * Validates 8-15 digit length, ignores ISO dates and headers, and tracks invalid lines.
 */
export const parseManualPhoneInput = (rawText: string): ParsedManualPhoneResult => {
  const seenDigits = new Set<string>();
  const phones: string[] = [];
  const namesByKey: Record<string, string> = {};
  const invalidLines: string[] = [];

  const lines = String(rawText || "").split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmedLine = rawLine.trim();
    if (!trimmedLine || ISO_DATE_REGEX.test(trimmedLine)) continue;
    if (isHeaderToken(trimmedLine, "phone")) continue;

    const cells = trimmedLine
      .split(/[,;\t]+/)
      .map(cleanCsvToken)
      .filter(Boolean);

    // Check whether line has multiple phone tokens (comma-separated raw phone list)
    const validPhoneCells: Array<{ digits: string; idx: number }> = [];
    cells.forEach((cell, idx) => {
      if (ISO_DATE_REGEX.test(cell)) return;
      const digits = cell.replace(/\D/g, "");
      if (digits.length >= 8 && digits.length <= 15) {
        validPhoneCells.push({ digits, idx });
      }
    });

    if (validPhoneCells.length === 0) {
      invalidLines.push(trimmedLine);
      continue;
    }

    if (validPhoneCells.length > 1) {
      for (const vp of validPhoneCells) {
        if (!seenDigits.has(vp.digits)) {
          seenDigits.add(vp.digits);
          phones.push(`+${vp.digits}`);
        }
      }
      continue;
    }

    const { digits } = validPhoneCells[0];
    const nameCells = cells.filter((cell) => {
      if (ISO_DATE_REGEX.test(cell)) return false;
      const d = cell.replace(/\D/g, "");
      return d.length < 8 && /[A-Za-z\u0600-\u06FF]/.test(cell);
    });
    const extractedName = nameCells.length > 0 ? nameCells[0] : "";

    if (!seenDigits.has(digits)) {
      seenDigits.add(digits);
      phones.push(`+${digits}`);
    }
    if (extractedName && !namesByKey[digits]) {
      namesByKey[digits] = extractedName;
    }
  }

  return { phones, namesByKey, invalidLines };
};
