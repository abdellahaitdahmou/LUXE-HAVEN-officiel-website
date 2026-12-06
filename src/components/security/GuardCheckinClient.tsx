"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ShieldCheck,
  Building2,
  Camera,
  CheckCircle2,
  AlertTriangle,
  Lock,
  LogOut,
  FileText,
  CreditCard,
  Sparkles,
  RefreshCw,
} from "lucide-react";

interface ApartmentOption {
  id: string;
  name: string;
}

interface DemoSample {
  id: string;
  label: string;
  documentType: "passport" | "national_id";
  fullName: string;
  documentNumber: string;
  simulatedRawOcr: string;
}

interface GuardCheckinClientProps {
  initialToken?: string;
}

/**
 * Pure in-memory parser for MRZ / Moroccan CIN OCR lines.
 * Returns only fullName & documentNumber; raw OCR text is discarded immediately by caller.
 */
function parseOcrTextForFields(
  rawText: string,
  docType: "passport" | "national_id"
): { fullName: string; documentNumber: string } | null {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (docType === "passport") {
    const mrz1 = lines.find((l) => /^P<[A-Z<]{5,}/i.test(l.replace(/\s+/g, "")));
    const mrz2 = lines.find((l) => /^[A-Z0-9<]{9,}[0-9][A-Z]{3}[0-9]{6}/i.test(l.replace(/\s+/g, "")));
    if (mrz1 && mrz2) {
      const clean1 = mrz1.replace(/\s+/g, "").slice(5);
      const [surname, given] = clean1.split("<<");
      const fullName = `${(given || "").replace(/<+/g, " ").trim()} ${(surname || "").replace(/<+/g, " ").trim()}`.trim();
      const docNum = mrz2.replace(/\s+/g, "").slice(0, 9).replace(/</g, "").trim();
      if (fullName.length >= 3 && docNum.length >= 5) {
        return { fullName, documentNumber: docNum };
      }
    }
  }

  // Generic / CIN pattern extraction
  const cinMatch = rawText.match(/\b([A-Z]{1,2}\d{4,7})\b/);
  const nameLine = lines.find(
    (l) =>
      /^[A-ZÀ-Ÿ\s'-]{5,45}$/i.test(l) &&
      !/(ROYAUME|MAROC|CARTE|NATIONALE|IDENTITE|PASSEPORT)/i.test(l)
  );
  if (cinMatch && nameLine) {
    return { fullName: nameLine.toUpperCase(), documentNumber: cinMatch[1].toUpperCase() };
  }
  return null;
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

export function GuardCheckinClient({ initialToken }: GuardCheckinClientProps) {
  const [phase, setPhase] = useState<"loading" | "invalid" | "verify" | "ready" | "receipt">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [building, setBuilding] = useState<{ id: string; name: string; city: string } | null>(null);
  const [apartments, setApartments] = useState<ApartmentOption[]>([]);
  const [hasStaffSession, setHasStaffSession] = useState(false);
  const [liveModeEnabled, setLiveModeEnabled] = useState(false);
  const [demoSamples, setDemoSamples] = useState<DemoSample[]>([]);

  // Verification form
  const [passcode, setPasscode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);

  // Check-in intake form (kept strictly in React state; never persisted in browser storage)
  const [propertyId, setPropertyId] = useState("");
  const [documentType, setDocumentType] = useState<"passport" | "national_id">("passport");
  const [fullName, setFullName] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [ocrUsed, setOcrUsed] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(makeIdempotencyKey);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [receiptCode, setReceiptCode] = useState("");
  const [receiptDuplicate, setReceiptDuplicate] = useState(false);

  // Camera OCR state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [ocrNotice, setOcrNotice] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        if (initialToken) {
          const res = await fetch("/api/security/session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "init_token", token: initialToken }),
          });
          // Remove raw token from URL immediately after server validation
          if (typeof window !== "undefined") {
            window.history.replaceState(null, "", "/security/check-in");
          }
          const data = await res.json();
          if (!active) return;
          if (!res.ok) {
            setErrorMsg(data.error || "Lien de sécurité invalide ou expiré.");
            setPhase("invalid");
            return;
          }
          setBuilding(data.building);
          setHasStaffSession(Boolean(data.hasStaffSession));
          setLiveModeEnabled(Boolean(data.liveModeEnabled));
          setPhase("verify");
          return;
        }

        // Check existing building-scoped guard session or challenge
        const res = await fetch("/api/security/session", { cache: "no-store" });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setErrorMsg(data.error || "Session expirée. Veuillez scanner le QR code du bâtiment.");
          setPhase("invalid");
          return;
        }
        setBuilding(data.building);
        setLiveModeEnabled(Boolean(data.liveModeEnabled));
        if (data.authenticated) {
          setApartments(data.apartments || []);
          setDemoSamples(data.demoSamples || []);
          if (data.apartments?.length === 1) setPropertyId(data.apartments[0].id);
          setPhase("ready");
        } else {
          setHasStaffSession(Boolean(data.hasStaffSession));
          setPhase("verify");
        }
      } catch {
        if (active) {
          setErrorMsg("Erreur de connexion au serveur.");
          setPhase("invalid");
        }
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [initialToken]);

  const handleVerify = async (useStaff: boolean) => {
    setIsVerifying(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/security/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          useStaff ? { action: "verify", useStaffSession: true } : { action: "verify", passcode }
        ),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Vérification refusée.");
        return;
      }
      setPasscode("");
      setBuilding(data.building);
      setApartments(data.apartments || []);
      setDemoSamples(data.demoSamples || []);
      setLiveModeEnabled(Boolean(data.liveModeEnabled));
      if (data.apartments?.length === 1) setPropertyId(data.apartments[0].id);
      setPhase("ready");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleOpenCamera = async () => {
    setOcrNotice(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setOcrNotice("Caméra non disponible sur cet appareil. Veuillez saisir les champs manuellement.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 50);
    } catch {
      setOcrNotice("Autorisation caméra refusée. Veuillez saisir le nom et le numéro manuellement.");
    }
  };

  const handleCaptureAndOcr = async () => {
    setOcrNotice(null);
    const video = videoRef.current;
    if (!video) return;

    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    // Immediately stop camera so no video/photo persists
    stopCamera();

    try {
      const TextDetectorCtor = (window as any).TextDetector;
      if (typeof TextDetectorCtor === "function") {
        const detector = new TextDetectorCtor();
        const blocks = await detector.detect(canvas);
        const combined = (blocks || []).map((b: any) => b.rawValue || "").join("\n");
        const parsed = parseOcrTextForFields(combined, documentType);
        // Zero out canvas pixels immediately; do not retain raw OCR text
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (parsed) {
          setFullName(parsed.fullName);
          setDocumentNumber(parsed.documentNumber);
          setOcrUsed(true);
          setOcrNotice("Champs extraits sur l'appareil. Vérifiez et corrigez si nécessaire.");
          return;
        }
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      setOcrNotice("Lecture automatique impossible sur cette capture. Veuillez saisir les informations manuellement.");
    } catch {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setOcrNotice("Lecture automatique indisponible. Veuillez saisir manuellement.");
    }
  };

  const handleUseDemoSample = (sample: DemoSample) => {
    setDocumentType(sample.documentType);
    const parsed = parseOcrTextForFields(sample.simulatedRawOcr, sample.documentType);
    setFullName(parsed?.fullName || sample.fullName);
    setDocumentNumber(parsed?.documentNumber || sample.documentNumber);
    setOcrUsed(true);
    setOcrNotice(`Données fictives chargées (${sample.label}). Vérifiez puis confirmez.`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/security/check-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          documentType,
          fullName,
          documentNumber,
          confirmedByGuard: confirmed,
          ocrUsed,
          idempotencyKey,
          isDemoSubmission: !liveModeEnabled,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "Erreur lors de l'envoi.");
        return;
      }

      // Clear all identity fields immediately after successful submission
      setFullName("");
      setDocumentNumber("");
      setConfirmed(false);
      setOcrUsed(false);
      setOcrNotice(null);
      setIdempotencyKey(makeIdempotencyKey());
      setReceiptCode(data.referenceCode);
      setReceiptDuplicate(Boolean(data.duplicate));
      setPhase("receipt");
    } catch {
      setErrorMsg("Erreur réseau. Vous pouvez réessayer sans risque de doublon.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    stopCamera();
    await fetch("/api/security/session", { method: "DELETE" });
    setPhase("invalid");
    setErrorMsg("Session gardien fermée.");
  };

  return (
    <div className="min-h-screen bg-[#FAF7EF] text-[#211D18] px-4 py-6">
      <div className="max-w-md mx-auto space-y-5">
        {/* Top Brand Bar */}
        <div className="bg-[#1C1814] text-[#FAF7EF] rounded-3xl p-5 shadow-lg border border-[#DFBA69]/30 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#DFBA69]">
              LUXE HAVEN &bull; SÉCURITÉ
            </div>
            <div className="font-serif text-lg font-bold mt-0.5 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#DFBA69] shrink-0" />
              <span>{building?.name || "Contrôle d'Arrivée"}</span>
            </div>
          </div>
          {phase === "ready" && (
            <button
              type="button"
              onClick={handleSignOut}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#DFBA69]"
              aria-label="Fermer la session"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Mode Démo Banner */}
        {!liveModeEnabled && phase !== "loading" && phase !== "invalid" && (
          <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <strong>Mode Démo Actif</strong> — Utilisez uniquement les exemples fictifs (données réelles désactivées avant approbation CNDP).
            </div>
          </div>
        )}

        {phase === "loading" && (
          <div className="bg-white rounded-3xl border border-[#E5DED1] p-10 text-center text-sm text-[#6E655B]">
            Vérification du lien de sécurité...
          </div>
        )}

        {phase === "invalid" && (
          <div className="bg-white rounded-3xl border border-rose-200 p-7 text-center space-y-3 shadow-sm">
            <Lock className="w-10 h-10 text-rose-600 mx-auto" />
            <h1 className="font-serif text-xl font-bold text-[#211D18]">Accès refusé</h1>
            <p className="text-sm text-[#6E655B]">
              {errorMsg || "Ce lien n'est plus valide. Demandez un nouveau QR code à votre responsable Luxe Haven."}
            </p>
          </div>
        )}

        {phase === "verify" && (
          <div className="bg-white rounded-3xl border border-[#E5DED1] p-6 space-y-5 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#1C1814] text-[#DFBA69] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h1 className="font-serif text-lg font-bold">Vérification Gardien</h1>
                <p className="text-xs text-[#6E655B]">
                  Confirmez votre identité pour accéder à {building?.name}.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {hasStaffSession && (
              <button
                type="button"
                disabled={isVerifying}
                onClick={() => handleVerify(true)}
                className="w-full min-h-[52px] rounded-2xl bg-[#1C1814] text-[#DFBA69] font-bold text-sm"
              >
                Continuer avec votre session Staff Luxe Haven
              </button>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleVerify(false);
              }}
              className="space-y-3"
            >
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                Code d&apos;accès du poste (PIN)
              </label>
              <input
                type="password"
                inputMode="numeric"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Ex: 482910"
                className="w-full min-h-[54px] px-4 rounded-2xl border border-[#E5DED1] text-lg font-mono font-bold tracking-widest text-center focus:ring-2 focus:ring-[#76531E] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isVerifying || !passcode.trim()}
                className="w-full min-h-[54px] rounded-2xl bg-[#76531E] text-white font-bold text-base disabled:opacity-50"
              >
                {isVerifying ? "Vérification..." : "Ouvrir le poste d'arrivée"}
              </button>
            </form>
          </div>
        )}

        {phase === "ready" && (
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-[#E5DED1] p-5 sm:p-6 space-y-5 shadow-sm">
            {errorMsg && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            {/* Demo Sample Buttons */}
            {!liveModeEnabled && demoSamples.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-[#FAF7EF] border border-[#E5DED1] space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#76531E] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Simuler un scan (Données fictives)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {demoSamples.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => handleUseDemoSample(s)}
                      className="min-h-[44px] px-3 rounded-xl bg-white border border-[#E5DED1] text-xs font-bold text-[#211D18] hover:border-[#76531E]"
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 1. Select Apartment */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                1. Appartement du bâtiment *
              </label>
              <select
                required
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="w-full min-h-[54px] px-4 rounded-2xl border border-[#E5DED1] bg-white text-sm font-bold focus:ring-2 focus:ring-[#76531E] focus:outline-none"
              >
                <option value="">Sélectionner un appartement...</option>
                {apartments.map((apt) => (
                  <option key={apt.id} value={apt.id}>
                    {apt.name}
                  </option>
                ))}
              </select>
            </div>

            {/* 2. Document Type */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                2. Type de pièce d&apos;identité *
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setDocumentType("passport")}
                  className={`min-h-[54px] rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    documentType === "passport"
                      ? "bg-[#1C1814] text-[#DFBA69] border-[#1C1814]"
                      : "bg-[#FAF7EF] text-[#211D18] border-[#E5DED1]"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Passeport</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDocumentType("national_id")}
                  className={`min-h-[54px] rounded-2xl border text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    documentType === "national_id"
                      ? "bg-[#1C1814] text-[#DFBA69] border-[#1C1814]"
                      : "bg-[#FAF7EF] text-[#211D18] border-[#E5DED1]"
                  }`}
                >
                  <CreditCard className="w-4 h-4" />
                  <span>CIN</span>
                </button>
              </div>
            </div>

            {/* 3. Rear Camera On-Device Scan */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                3. Scanner le document (Caméra arrière)
              </label>

              {!cameraOpen ? (
                <button
                  type="button"
                  onClick={handleOpenCamera}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-dashed border-[#76531E]/50 bg-[#FAF7EF] text-[#76531E] font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Camera className="w-5 h-5" />
                  <span>Ouvrir la caméra pour scanner</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full rounded-2xl bg-black aspect-[4/3] object-cover"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[48px] rounded-xl border border-[#E5DED1] font-bold text-xs"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureAndOcr}
                      className="min-h-[48px] rounded-xl bg-[#1C1814] text-[#DFBA69] font-bold text-xs"
                    >
                      Capturer &amp; Lire
                    </button>
                  </div>
                </div>
              )}

              {ocrNotice && (
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs">
                  {ocrNotice}
                </div>
              )}
            </div>

            {/* 4. Review / Manual Entry Fields */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B] mb-1">
                  Nom complet *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  autoComplete="off"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="NOM ET PRÉNOM"
                  className="w-full min-h-[52px] px-4 rounded-2xl border border-[#E5DED1] text-base font-semibold uppercase focus:ring-2 focus:ring-[#76531E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B] mb-1">
                  Numéro du document *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  autoComplete="off"
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value)}
                  placeholder="Ex: DM9042187 ou JB492018"
                  className="w-full min-h-[52px] px-4 rounded-2xl border border-[#E5DED1] text-base font-mono font-bold uppercase focus:ring-2 focus:ring-[#76531E] focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#FAF7EF] border border-[#E5DED1] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 w-5 h-5 accent-[#76531E]"
              />
              <span className="text-xs font-medium text-[#211D18] leading-relaxed">
                Je confirme avoir vérifié le document original et l&apos;exactitude du nom et du numéro ci-dessus.
              </span>
            </label>

            <button
              type="submit"
              disabled={isSubmitting || !confirmed || !propertyId}
              className="w-full min-h-[56px] rounded-2xl bg-[#1C1814] text-[#DFBA69] font-bold text-base shadow-lg disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting && <RefreshCw className="w-4 h-4 animate-spin" />}
              <span>{isSubmitting ? "Envoi en cours..." : "Envoyer l'arrivée à Luxe Haven"}</span>
            </button>
          </form>
        )}

        {phase === "receipt" && (
          <div className="bg-white rounded-3xl border border-emerald-200 p-7 text-center space-y-4 shadow-sm">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="font-serif text-xl font-bold text-[#211D18]">
              {receiptDuplicate ? "Arrivée déjà enregistrée" : "Arrivée enregistrée"}
            </h2>
            <p className="text-xs text-[#6E655B]">
              Aucune photo ni donnée d&apos;identité n&apos;a été conservée sur cet appareil.
            </p>
            <div className="p-4 rounded-2xl bg-[#FAF7EF] border border-[#E5DED1]">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#6E655B]">
                Référence de reçu
              </div>
              <div className="font-mono text-2xl font-bold text-[#76531E] mt-1">{receiptCode}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setReceiptCode("");
                setReceiptDuplicate(false);
                setPhase("ready");
              }}
              className="w-full min-h-[54px] rounded-2xl bg-[#1C1814] text-[#DFBA69] font-bold text-sm"
            >
              Enregistrer un autre visiteur
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
