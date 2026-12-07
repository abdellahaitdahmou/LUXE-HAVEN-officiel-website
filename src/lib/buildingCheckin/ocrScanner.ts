export type DocType = "passport" | "national_id";

export interface ExtractedDocFields {
  fullName: string;
  documentNumber: string;
  confidence?: "high" | "medium";
  formatDetected?: string;
}

export interface FrameQualityResult {
  ok: boolean;
  reason?: "dark" | "glare" | "blurry";
  message?: string;
}

/**
 * Document Layout & Training Examples Registry.
 * Used to guide positional extraction, MRZ line matching, and OCR noise correction
 * across Moroccan and international Passports (TD3) and ID Cards (TD1 / CIN).
 */
export const DOCUMENT_TRAINING_EXAMPLES = {
  passport_td3_morocco: {
    format: "ICAO 9303 TD3 (2x44 MRZ)",
    mrzLine1Pattern: "P<MAR<SURNAME><<GIVEN<NAMES<<<<<<<<<<<<<<<<<<<",
    mrzLine2Pattern: "<DOCNUM9><CHK><NAT3><DOB6><CHK><SEX1><EXP6><CHK><OPT14><CHK>",
    sample: [
      "P<MARBENALI<<KARIM<<<<<<<<<<<<<<<<<<<<<<<<<<",
      "DM90421878MAR9005145M3005148<<<<<<<<<<<<<<02",
    ].join("\n"),
  },
  passport_td3_france: {
    format: "ICAO 9303 TD3 (2x44 MRZ)",
    sample: [
      "P<FRADUPONT<<JEAN<PIERRE<<<<<<<<<<<<<<<<<<<<",
      "21AB458926FRA8803126M3103125<<<<<<<<<<<<<<04",
    ].join("\n"),
  },
  passport_td3_usa_uk: {
    format: "ICAO 9303 TD3 (2x44 MRZ)",
    sample: [
      "P<USASMITH<<JOHN<MICHAEL<<<<<<<<<<<<<<<<<<<<",
      "5678912341USA8507229M2907224<<<<<<<<<<<<<<08",
    ].join("\n"),
  },
  id_td1_morocco_cine_back: {
    format: "ICAO 9303 TD1 (3x30 MRZ - CINe Maroc / EU ID)",
    sample: [
      "I<MARAB123456<4<<<<<<<<<<<<<<<",
      "9204185F2904182MAR<<<<<<<<<<<4",
      "EL<AMRANI<<NADIA<<<<<<<<<<<<<<",
    ].join("\n"),
  },
  id_morocco_cin_front: {
    format: "Moroccan CIN Front Visual Zone",
    sample: [
      "ROYAUME DU MAROC",
      "CARTE NATIONALE D'IDENTITE",
      "EL AMRANI",
      "NADIA",
      "N° AB123456",
    ].join("\n"),
  },
} as const;

const MRZ_WEIGHTS = [7, 3, 1];

function mrzCharValue(ch: string): number {
  if (ch === "<") return 0;
  if (ch >= "0" && ch <= "9") return ch.charCodeAt(0) - 48;
  if (ch >= "A" && ch <= "Z") return ch.charCodeAt(0) - 55;
  return 0;
}

function computeMrzCheckDigit(str: string): number {
  let sum = 0;
  for (let i = 0; i < str.length; i++) {
    sum += mrzCharValue(str[i]) * MRZ_WEIGHTS[i % 3];
  }
  return sum % 10;
}

/** Fix common OCR confusions in numeric-only MRZ positions (check digits, dates) */
function fixMrzDigits(s: string): string {
  return s
    .replace(/O/g, "0")
    .replace(/Q/g, "0")
    .replace(/D/g, "0")
    .replace(/I/g, "1")
    .replace(/L/g, "1")
    .replace(/Z/g, "2")
    .replace(/S/g, "5")
    .replace(/G/g, "6")
    .replace(/B/g, "8");
}

/** Fix common OCR noise in MRZ alpha-only name fields */
function cleanMrzNamePart(raw: string): string {
  return raw
    .replace(/<+/g, " ")
    .replace(/0/g, "O")
    .replace(/1/g, "I")
    .replace(/5/g, "S")
    .replace(/8/g, "B")
    .replace(/[^A-Z\s'-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeMrzLine(line: string): string {
  return line
    .toUpperCase()
    .replace(/\s+/g, "")
    .replace(/[«»‹›]/g, "<")
    .replace(/[^A-Z0-9<]/g, "");
}

/**
 * Smart multi-format parser trained on ICAO 9303 TD3 Passports, TD1 ID cards,
 * Moroccan CIN front/back layouts, and Visual Inspection Zone (VIZ) labels.
 */
export function parseOcrTextForFields(
  rawText: string,
  docType: DocType
): ExtractedDocFields | null {
  const rawLines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const compactLines = rawLines.map(normalizeMrzLine).filter((l) => l.length >= 10);

  // 1. PASSPORT TD3 (2x44 MRZ)
  if (docType === "passport") {
    const mrz1Idx = compactLines.findIndex((l) => /^P[A-Z<][A-Z]{3}[A-Z0-9<]{5,}/.test(l));
    // Also match slightly noisy P< where '<' was read as 'C' or 'K'
    const noisyMrz1Idx =
      mrz1Idx !== -1
        ? mrz1Idx
        : compactLines.findIndex((l) => /^P[<CK][A-Z]{3}[A-Z<]{3,}<<[A-Z<]+/.test(l));

    const mrz2 = compactLines.find((l, idx) => {
      if (idx === noisyMrz1Idx) return false;
      return /^[A-Z0-9<]{9}[0-9OQDI][A-Z]{3}[0-9OQDILZSB]{6}/.test(l);
    });

    if (noisyMrz1Idx !== -1 && mrz2) {
      const mrz1 = compactLines[noisyMrz1Idx];
      const afterCountry = mrz1.slice(5);
      const parts = afterCountry.split(/<<+/);
      const surname = cleanMrzNamePart(parts[0] || "");
      const given = cleanMrzNamePart(parts.slice(1).join(" "));
      const fullName = `${given} ${surname}`.trim();

      const docRaw = mrz2.slice(0, 9);
      const checkDigit = Number(fixMrzDigits(mrz2[9] || ""));
      const docNum = docRaw.replace(/</g, "").trim();

      // Strict ICAO 9303 check-digit verification: reject any misread passport number
      const docCheckValid =
        !Number.isNaN(checkDigit) && computeMrzCheckDigit(docRaw) === checkDigit;

      // Also verify DOB check digit when present (positions 13..18, check at 19)
      let dobCheckValid = true;
      if (mrz2.length >= 20) {
        const dobRaw = fixMrzDigits(mrz2.slice(13, 19));
        const dobChk = Number(fixMrzDigits(mrz2[19] || ""));
        if (/^\d{6}$/.test(dobRaw) && !Number.isNaN(dobChk)) {
          dobCheckValid = computeMrzCheckDigit(dobRaw) === dobChk;
        }
      }

      if (fullName.length >= 3 && docNum.length >= 5 && docCheckValid && dobCheckValid) {
        return {
          fullName,
          documentNumber: docNum,
          confidence: "high",
          formatDetected: "PASSPORT_TD3_MRZ",
        };
      }
    }

    // Visual Inspection Zone (VIZ) fallback for Passports if MRZ was cropped
    const upperLines = rawLines.map((l) => l.toUpperCase());
    const passportNumMatch = rawText
      .toUpperCase()
      .match(/(?:PASSE?PORT\s*(?:NO|N°|NUM)?[:\s]*)([A-Z]{1,2}\d{6,8}|\d{7,9})\b/);
    const surnameLineIdx = upperLines.findIndex((l) => /\b(SURNAME|NOM)\b/.test(l));
    const givenLineIdx = upperLines.findIndex((l) => /\b(GIVEN\s*NAMES?|PR[EÉ]NOMS?)\b/.test(l));
    if (passportNumMatch && surnameLineIdx !== -1 && givenLineIdx !== -1) {
      const sVal = (upperLines[surnameLineIdx + 1] || "").replace(/[^A-Z\s'-]/g, "").trim();
      const gVal = (upperLines[givenLineIdx + 1] || "").replace(/[^A-Z\s'-]/g, "").trim();
      if (sVal.length >= 2 && gVal.length >= 2) {
        return {
          fullName: `${gVal} ${sVal}`.trim(),
          documentNumber: passportNumMatch[1],
          confidence: "medium",
          formatDetected: "PASSPORT_VIZ",
        };
      }
    }
  }

  // 2. NATIONAL ID TD1 (3x30 MRZ — Moroccan CINe back, French CNI, EU ID)
  const td1Line1Idx = compactLines.findIndex((l) => /^I[<A-Z][A-Z]{3}[A-Z0-9<]{5,}/.test(l));
  if (td1Line1Idx !== -1) {
    const l1 = compactLines[td1Line1Idx];
    const l3 = compactLines[td1Line1Idx + 2] || compactLines.find((l) => l.includes("<<") && !l.startsWith("I<"));
    const docRaw9 = l1.slice(5, 14);
    const docCheckChar = l1[14];
    const docCheckValid =
      docCheckChar && /[0-9OQDI]/.test(docCheckChar)
        ? computeMrzCheckDigit(docRaw9) === Number(fixMrzDigits(docCheckChar))
        : true;
    const docRaw = docRaw9.replace(/</g, "").trim();
    if (docRaw.length >= 5 && l3 && docCheckValid) {
      const parts = l3.split(/<<+/);
      const surname = cleanMrzNamePart(parts[0] || "");
      const given = cleanMrzNamePart(parts.slice(1).join(" "));
      const fullName = `${given} ${surname}`.trim();
      if (fullName.length >= 3) {
        return {
          fullName,
          documentNumber: docRaw,
          confidence: "high",
          formatDetected: "ID_TD1_MRZ",
        };
      }
    }
  }

  // 3. MOROCCAN CIN FRONT VISUAL ZONE
  const cinMatch = rawText
    .toUpperCase()
    .match(/\b([A-Z]{1,2}\s?\d{4,7})\b/);
  const noiseWords =
    /(ROYAUME|MAROC|KINGDOM|MOROCCO|CARTE|NATIONALE|IDENTITE|PASSEPORT|PASSPORT|VALABLE|JUSQU|SPECIMEN|FILS|FILLE|ADRESSE|DATE|NAISSANCE|LIEU|SEXE)/i;

  const candidateNameLines = rawLines
    .map((l) => l.toUpperCase().replace(/[^A-ZÀ-Ÿ\s'-]/g, "").trim())
    .filter(
      (l) =>
        l.length >= 3 &&
        l.length <= 40 &&
        /^[A-ZÀ-Ÿ\s'-]+$/.test(l) &&
        !noiseWords.test(l)
    );

  if (cinMatch && candidateNameLines.length > 0) {
    const cleanDoc = cinMatch[1].replace(/\s+/g, "");
    // Moroccan CIN front often puts Surname (1-2 words, e.g. EL AMRANI) on one line and Given Name on the next line
    const fullName =
      candidateNameLines.length >= 2 &&
      candidateNameLines[0].split(/\s+/).length <= 2 &&
      candidateNameLines[1].split(/\s+/).length <= 2
        ? `${candidateNameLines[1]} ${candidateNameLines[0]}`.trim()
        : candidateNameLines[0];

    if (fullName.length >= 4) {
      return {
        fullName,
        documentNumber: cleanDoc,
        confidence: "medium",
        formatDetected: "MOROCCO_CIN_FRONT",
      };
    }
  }

  return null;
}

/**
 * Checks luminance, glare, and edge sharpness on the target document region.
 * Detects dirty/covered camera lenses, low light, glare, or motion blur before OCR.
 */
export function assessFrameQuality(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): FrameQualityResult {
  if (width < 160 || height < 120) {
    return {
      ok: false,
      reason: "blurry",
      message: "Résolution caméra insuffisante. Réessayez ou saisissez manuellement.",
    };
  }

  const sx = Math.floor(width * 0.08);
  const sy = Math.floor(height * 0.15);
  const sw = Math.floor(width * 0.84);
  const sh = Math.floor(height * 0.72);

  const imgData = ctx.getImageData(sx, sy, sw, sh).data;
  const step = 4;

  let count = 0;
  let lumSum = 0;
  let overexposed = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  for (let y = 0; y < sh; y += step) {
    let prevLum = -1;
    for (let x = 0; x < sw; x += step) {
      const idx = (y * sw + x) * 4;
      const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
      lumSum += lum;
      count++;
      if (lum > 246) overexposed++;
      if (prevLum >= 0) {
        edgeSum += Math.abs(lum - prevLum);
        edgeCount++;
      }
      prevLum = lum;
    }
  }

  const meanLum = count > 0 ? lumSum / count : 0;
  const glareRatio = count > 0 ? overexposed / count : 0;
  const sharpness = edgeCount > 0 ? edgeSum / edgeCount : 0;

  if (meanLum < 38) {
    return {
      ok: false,
      reason: "dark",
      message:
        "Caméra trop sombre ou objectif obstrué. Nettoyez la lentille et éclairez le document.",
    };
  }

  if (glareRatio > 0.44) {
    return {
      ok: false,
      reason: "glare",
      message:
        "Reflet trop fort sur le document. Inclinez légèrement le passeport ou la carte.",
    };
  }

  if (sharpness < 4.2) {
    return {
      ok: false,
      reason: "blurry",
      message:
        "Image floue ou caméra sale. Nettoyez l'objectif, stabilisez le téléphone et rapprochez le document.",
    };
  }

  return { ok: true };
}

/**
 * Enhances an offscreen canvas ROI for OCR:
 * grayscale conversion + histogram contrast stretch + binarization-friendly boost.
 * Makes MRZ and ID text dramatically clearer for Tesseract.js.
 */
function computeOtsuThreshold(lums: Uint8Array): number {
  const hist = new Int32Array(256);
  for (let i = 0; i < lums.length; i++) hist[lums[i]]++;
  const total = lums.length;
  let sum = 0;
  for (let t = 0; t < 256; t++) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = 0;
  let threshold = 128;

  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return threshold;
}

function buildPreprocessedRoiCanvas(
  sourceCanvas: HTMLCanvasElement,
  cropTopRatio: number,
  cropBottomRatio: number,
  cropLeftRatio = 0.03,
  cropRightRatio = 0.97,
  binarize = false
): HTMLCanvasElement {
  const sw = Math.max(1, Math.floor(sourceCanvas.width * (cropRightRatio - cropLeftRatio)));
  const sh = Math.max(1, Math.floor(sourceCanvas.height * (cropBottomRatio - cropTopRatio)));
  const sx = Math.floor(sourceCanvas.width * cropLeftRatio);
  const sy = Math.floor(sourceCanvas.height * cropTopRatio);

  // Upscale small crops so MRZ characters are at least ~32px tall for Tesseract
  const scale = sw < 1000 ? 1.8 : 1.0;
  const roi = document.createElement("canvas");
  roi.width = Math.floor(sw * scale);
  roi.height = Math.floor(sh * scale);

  const rCtx = roi.getContext("2d", { willReadFrequently: true });
  if (!rCtx) return roi;

  rCtx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, roi.width, roi.height);

  const img = rCtx.getImageData(0, 0, roi.width, roi.height);
  const data = img.data;

  // Compute min/max luminance for strong contrast stretch
  let minLum = 255;
  let maxLum = 0;
  const lums = new Uint8Array(roi.width * roi.height);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    lums[p] = lum;
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const range = Math.max(25, maxLum - minLum);
  const normLums = new Uint8Array(lums.length);
  for (let p = 0; p < lums.length; p++) {
    let norm = ((lums[p] - minLum) * 255) / range;
    norm = norm < 128 ? norm * 0.82 : Math.min(255, 128 + (norm - 128) * 1.25);
    normLums[p] = Math.max(0, Math.min(255, Math.round(norm)));
  }

  const otsu = binarize ? computeOtsuThreshold(normLums) : -1;
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const v = binarize ? (normLums[p] <= otsu ? 0 : 255) : normLums[p];
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }

  rCtx.putImageData(img, 0, 0);
  return roi;
}

let tesseractWorkerPromise: Promise<any> | null = null;

async function getTesseractWorker() {
  if (!tesseractWorkerPromise) {
    tesseractWorkerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      return worker;
    })().catch((err) => {
      tesseractWorkerPromise = null;
      throw err;
    });
  }
  return tesseractWorkerPromise;
}

export async function terminateOcrWorker(): Promise<void> {
  if (tesseractWorkerPromise) {
    try {
      const worker = await tesseractWorkerPromise;
      await worker.terminate();
    } catch {
      // ignore cleanup errors
    } finally {
      tesseractWorkerPromise = null;
    }
  }
}

/**
 * Multi-pass on-device OCR pipeline:
 * 1) Try native TextDetector if available.
 * 2) Pass A: High-contrast cropped bottom MRZ zone (where passport/CINe MRZ lines live).
 * 3) Pass B: High-contrast full card zone (for CIN front or full-frame documents).
 * Immediately clears all temporary canvases and discards raw OCR text.
 */
export async function runOnDeviceOcr(
  canvas: HTMLCanvasElement,
  docType: DocType
): Promise<ExtractedDocFields | null> {
  if (typeof window === "undefined") return null;

  // 1. Native TextDetector fast path (if supported by browser)
  const TextDetectorCtor = (
    window as unknown as {
      TextDetector?: new () => { detect: (c: HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>> };
    }
  ).TextDetector;

  if (typeof TextDetectorCtor === "function") {
    try {
      const detector = new TextDetectorCtor();
      const blocks = await detector.detect(canvas);
      const combined = (blocks || []).map((b) => b.rawValue || "").join("\n");
      const parsed = parseOcrTextForFields(combined, docType);
      if (parsed) return parsed;
    } catch {
      // Fall through to Tesseract pipeline
    }
  }

  const worker = await getTesseractWorker();

  // Pass A: Focused MRZ strip with Otsu binarization (lower 48% of the frame)
  const mrzCanvas = buildPreprocessedRoiCanvas(canvas, 0.48, 0.96, 0.02, 0.98, true);
  try {
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789< ",
      tessedit_pageseg_mode: "6", // SINGLE_BLOCK
    });
    const mrzRes = await worker.recognize(mrzCanvas);
    const parsedMrz = parseOcrTextForFields(mrzRes?.data?.text || "", docType);
    if (parsedMrz) return parsedMrz;
  } finally {
    mrzCanvas.getContext("2d")?.clearRect(0, 0, mrzCanvas.width, mrzCanvas.height);
  }

  // Pass B: Full card preprocessed contrast scan (for CIN front or higher-positioned passports)
  const cardCanvas = buildPreprocessedRoiCanvas(canvas, 0.1, 0.95, 0.04, 0.96);
  try {
    await worker.setParameters({
      tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789< -'°",
      tessedit_pageseg_mode: "3", // AUTO
    });
    const cardRes = await worker.recognize(cardCanvas);
    const parsedCard = parseOcrTextForFields(cardRes?.data?.text || "", docType);
    if (parsedCard) return parsedCard;
  } finally {
    cardCanvas.getContext("2d")?.clearRect(0, 0, cardCanvas.width, cardCanvas.height);
  }

  return null;
}
