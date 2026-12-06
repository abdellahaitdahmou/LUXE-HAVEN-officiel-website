export type DocType = "passport" | "national_id";

export interface ExtractedDocFields {
  fullName: string;
  documentNumber: string;
}

export interface FrameQualityResult {
  ok: boolean;
  reason?: "dark" | "glare" | "blurry";
  message?: string;
}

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

/**
 * Pure in-memory parser for ICAO 9303 Passport MRZ and Moroccan CIN OCR lines.
 * Returns only fullName & documentNumber; raw OCR text is discarded immediately by caller.
 */
export function parseOcrTextForFields(
  rawText: string,
  docType: DocType
): ExtractedDocFields | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim().toUpperCase())
    .filter(Boolean);

  if (docType === "passport") {
    const compactLines = lines.map((l) => l.replace(/\s+/g, ""));
    const mrz1Idx = compactLines.findIndex((l) => /^P<[A-Z<]{5,}/.test(l));
    const mrz2 =
      compactLines.find(
        (l, idx) => idx !== mrz1Idx && /^[A-Z0-9<]{9,}[0-9O][A-Z]{3}[0-9O]{6}/.test(l)
      ) ||
      compactLines.find((l) => /^[A-Z0-9<]{9}[0-9][A-Z]{3}[0-9]{6}/.test(l));

    if (mrz1Idx !== -1 && mrz2) {
      const mrz1 = compactLines[mrz1Idx];
      const clean1 = mrz1.slice(5);
      const parts = clean1.split("<<");
      const surname = (parts[0] || "").replace(/<+/g, " ").replace(/[^A-Z\s'-]/g, "").trim();
      const given = (parts[1] || "").replace(/<+/g, " ").replace(/[^A-Z\s'-]/g, "").trim();
      const fullName = `${given} ${surname}`.trim();

      const docRaw = mrz2.slice(0, 9);
      const checkChar = mrz2[9] === "O" ? "0" : mrz2[9];
      const checkDigit = Number(checkChar);
      const docNum = docRaw.replace(/</g, "").trim();

      // Verify ICAO 9303 passport number check digit when it is a digit
      const checkValid =
        !Number.isNaN(checkDigit) && computeMrzCheckDigit(docRaw) === checkDigit;

      if (fullName.length >= 3 && docNum.length >= 5 && checkValid) {
        return { fullName, documentNumber: docNum };
      }
      // Fallback if MRZ check digit wasn't cleanly read on one char, still require strict format
      if (fullName.length >= 4 && /^[A-Z0-9]{6,9}$/.test(docNum) && parts.length >= 2) {
        return { fullName, documentNumber: docNum };
      }
    }
  }

  // Generic / Moroccan CIN pattern extraction
  const cinMatch = rawText.toUpperCase().match(/\b([A-Z]{1,2}\d{4,7})\b/);
  const nameLine = lines.find(
    (l) =>
      /^[A-ZÀ-Ÿ\s'-]{5,45}$/.test(l) &&
      !/(ROYAUME|MAROC|CARTE|NATIONALE|IDENTITE|PASSEPORT|KINGDOM|MOROCCO|PASSPORT)/i.test(l)
  );
  if (cinMatch && nameLine) {
    return { fullName: nameLine, documentNumber: cinMatch[1] };
  }

  return null;
}

/**
 * Checks luminance, glare, and edge sharpness on the captured frame.
 * Helps detect dirty/covered camera lenses, low light, or motion blur before OCR.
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

  // Sample a central/lower-center strip where documents & MRZ are held
  const sx = Math.floor(width * 0.1);
  const sy = Math.floor(height * 0.2);
  const sw = Math.floor(width * 0.8);
  const sh = Math.floor(height * 0.65);

  const imgData = ctx.getImageData(sx, sy, sw, sh).data;
  const step = 4; // sample every 4th pixel for fast mobile execution

  let count = 0;
  let lumSum = 0;
  let overexposed = 0;
  let edgeSum = 0;
  let edgeCount = 0;

  let prevLum = -1;
  for (let y = 0; y < sh; y += step) {
    prevLum = -1;
    for (let x = 0; x < sw; x += step) {
      const idx = (y * sw + x) * 4;
      const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
      lumSum += lum;
      count++;
      if (lum > 245) overexposed++;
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

  if (meanLum < 40) {
    return {
      ok: false,
      reason: "dark",
      message:
        "Caméra trop sombre ou objectif obstrué. Nettoyez la lentille et éclairez le document.",
    };
  }

  if (glareRatio > 0.42) {
    return {
      ok: false,
      reason: "glare",
      message:
        "Reflet ou lumière trop forte sur le document. Inclinez légèrement le passeport.",
    };
  }

  if (sharpness < 4.5) {
    return {
      ok: false,
      reason: "blurry",
      message:
        "Image floue ou caméra sale. Nettoyez l'objectif, stabilisez le téléphone et rapprochez le document.",
    };
  }

  return { ok: true };
}

let tesseractWorkerPromise: Promise<any> | null = null;

async function getTesseractWorker() {
  if (!tesseractWorkerPromise) {
    tesseractWorkerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("eng");
      await worker.setParameters({
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789< -'",
      });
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
 * Runs 100% on-device OCR (native TextDetector if available, otherwise Tesseract.js WASM).
 * Immediately extracts only fullName + documentNumber and discards raw text.
 */
export async function runOnDeviceOcr(
  canvas: HTMLCanvasElement,
  docType: DocType
): Promise<ExtractedDocFields | null> {
  if (typeof window === "undefined") return null;

  // 1. Try native browser TextDetector if available
  const TextDetectorCtor = (window as unknown as { TextDetector?: new () => { detect: (c: HTMLCanvasElement) => Promise<Array<{ rawValue?: string }>> } }).TextDetector;
  if (typeof TextDetectorCtor === "function") {
    try {
      const detector = new TextDetectorCtor();
      const blocks = await detector.detect(canvas);
      const combined = (blocks || []).map((b) => b.rawValue || "").join("\n");
      const parsed = parseOcrTextForFields(combined, docType);
      if (parsed) return parsed;
    } catch {
      // Fall back to Tesseract.js WASM
    }
  }

  // 2. Universal on-device Tesseract.js WASM worker
  const worker = await getTesseractWorker();
  const result = await worker.recognize(canvas);
  const text: string = result?.data?.text || "";
  return parseOcrTextForFields(text, docType);
}
