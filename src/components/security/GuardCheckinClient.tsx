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

import {
  parseOcrTextForFields,
  assessFrameQuality,
  runOnDeviceOcr,
  terminateOcrWorker,
} from "@/lib/buildingCheckin/ocrScanner";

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
  const [linkQuota, setLinkQuota] = useState<{
    maxGuests: number;
    submittedCount: number;
    remainingGuests: number;
  }>({ maxGuests: 1, submittedCount: 0, remainingGuests: 1 });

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
  const scanTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanBusyRef = useRef(false);
  const scanAttemptsRef = useRef(0);
  const cameraActiveRef = useRef(false);
  const lastCandidateRef = useRef<{ fullName: string; documentNumber: string } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isAutoScanning, setIsAutoScanning] = useState(false);
  const [scanPausedError, setScanPausedError] = useState<string | null>(null);
  const [ocrNotice, setOcrNotice] = useState<{ type: "info" | "success" | "error"; text: string } | null>(null);

  const stopCamera = () => {
    cameraActiveRef.current = false;
    lastCandidateRef.current = null;
    setIsAutoScanning(false);
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      terminateOcrWorker();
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
          if (data.linkQuota) setLinkQuota(data.linkQuota);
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
      if (data.linkQuota) setLinkQuota(data.linkQuota);
      setLiveModeEnabled(Boolean(data.liveModeEnabled));
      if (data.apartments?.length === 1) setPropertyId(data.apartments[0].id);
      setPhase("ready");
    } finally {
      setIsVerifying(false);
    }
  };

  const runSingleFrameScan = async (manualTrigger = false): Promise<boolean> => {
    if (scanBusyRef.current) return false;
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return false;
    }

    scanBusyRef.current = true;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      scanBusyRef.current = false;
      return false;
    }

    try {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // 1. Check lens cleanliness, brightness, and sharpness before OCR
      const quality = assessFrameQuality(ctx, canvas.width, canvas.height);
      if (!quality.ok) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        scanAttemptsRef.current += 1;
        setOcrNotice({
          type: "error",
          text: quality.message || "Image peu claire. Nettoyez la caméra et réessayez.",
        });
        if (manualTrigger || scanAttemptsRef.current >= 8) {
          setScanPausedError(
            quality.message ||
              "La caméra semble sale, floue ou trop sombre. Nettoyez l'objectif et réessayez."
          );
          setIsAutoScanning(false);
        }
        return false;
      }

      // 2. Run 100% on-device OCR (no photo or raw OCR ever retained)
      const parsed = await runOnDeviceOcr(canvas, documentType);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (parsed) {
        const prev = lastCandidateRef.current;
        const agreedAcrossFrames =
          prev &&
          prev.documentNumber === parsed.documentNumber &&
          prev.fullName === parsed.fullName;

        // Require 2-frame consensus for auto-scan (or high-confidence ICAO check-digit match on manual capture)
        if (!agreedAcrossFrames && !(manualTrigger && parsed.confidence === "high")) {
          lastCandidateRef.current = {
            fullName: parsed.fullName,
            documentNumber: parsed.documentNumber,
          };
          setOcrNotice({
            type: "info",
            text: "Vérification de précision en cours — maintenez le document stable...",
          });
          return false;
        }

        stopCamera();
        setFullName(parsed.fullName);
        setDocumentNumber(parsed.documentNumber);
        setOcrUsed(true);
        setScanPausedError(null);
        setOcrNotice({
          type: "success",
          text:
            documentType === "passport"
              ? "Passeport vérifié automatiquement ! Vérifiez et confirmez les informations ci-dessous."
              : "Pièce d'identité vérifiée automatiquement ! Vérifiez et confirmez les informations ci-dessous.",
        });
        return true;
      }

      scanAttemptsRef.current += 1;
      const unclearMsg =
        "Informations illisibles ou incomplètes. Alignez bien la zone MRZ (bas du passeport) dans le cadre.";
      setOcrNotice({ type: "error", text: unclearMsg });

      if (manualTrigger || scanAttemptsRef.current >= 8) {
        setScanPausedError(
          "Impossible de lire clairement les informations après plusieurs tentatives. Nettoyez la caméra, améliorez l'éclairage et réessayez, ou utilisez la saisie manuelle."
        );
        setIsAutoScanning(false);
      }
      return false;
    } catch {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      setScanPausedError(
        "Erreur du lecteur optique sur cet appareil. Réessayez ou saisissez manuellement."
      );
      setOcrNotice({
        type: "error",
        text: "Erreur de lecture automatique. Réessayez ou saisissez manuellement.",
      });
      setIsAutoScanning(false);
      return false;
    } finally {
      scanBusyRef.current = false;
    }
  };

  const scheduleNextAutoScan = () => {
    if (!cameraActiveRef.current) return;
    scanTimerRef.current = setTimeout(async () => {
      if (!cameraActiveRef.current) return;
      const done = await runSingleFrameScan(false);
      if (!done && cameraActiveRef.current && scanAttemptsRef.current < 8) {
        scheduleNextAutoScan();
      }
    }, 1050);
  };

  const handleOpenCamera = async () => {
    setOcrNotice(null);
    setScanPausedError(null);
    scanAttemptsRef.current = 0;

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setOcrNotice({
        type: "error",
        text: "Caméra non disponible sur cet appareil. Veuillez saisir les champs manuellement.",
      });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      streamRef.current = stream;
      cameraActiveRef.current = true;
      setCameraOpen(true);
      setIsAutoScanning(true);
      setOcrNotice({
        type: "info",
        text: "Scan automatique actif : placez le passeport ou la CIN dans le cadre...",
      });
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current
            .play()
            .then(() => {
              scheduleNextAutoScan();
            })
            .catch(() => {
              scheduleNextAutoScan();
            });
        }
      }, 100);
    } catch {
      setOcrNotice({
        type: "error",
        text: "Autorisation caméra refusée ou caméra occupée. Vérifiez les permissions puis réessayez, ou saisissez manuellement.",
      });
    }
  };

  const handleRetryAutoScan = () => {
    setScanPausedError(null);
    scanAttemptsRef.current = 0;
    setIsAutoScanning(true);
    setOcrNotice({
      type: "info",
      text: "Nouvelle tentative de scan automatique en cours...",
    });
    scheduleNextAutoScan();
  };

  const handleCaptureAndOcr = async () => {
    if (scanTimerRef.current) {
      clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanPausedError(null);
    await runSingleFrameScan(true);
  };

  const handleUseDemoSample = (sample: DemoSample) => {
    setDocumentType(sample.documentType);
    const parsed = parseOcrTextForFields(sample.simulatedRawOcr, sample.documentType);
    setFullName(parsed?.fullName || sample.fullName);
    setDocumentNumber(parsed?.documentNumber || sample.documentNumber);
    setOcrUsed(true);
    setOcrNotice({
      type: "info",
      text: `Données fictives chargées (${sample.label}). Vérifiez puis confirmez.`,
    });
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
      if (data.linkQuota) setLinkQuota(data.linkQuota);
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

        {phase === "ready" && linkQuota.remainingGuests <= 0 && (
          <div className="bg-white rounded-3xl border border-emerald-200 p-7 text-center space-y-4 shadow-sm">
            <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="font-serif text-xl font-bold text-[#211D18]">
              Tous les voyageurs ({linkQuota.submittedCount} / {linkQuota.maxGuests}) ont été scannés
            </h2>
            <p className="text-xs text-[#6E655B]">
              Les documents ont été envoyés à Luxe Haven et sont en attente de validation par l&apos;administrateur. Aucun autre passeport ne peut être ajouté sur ce lien.
            </p>
          </div>
        )}

        {phase === "ready" && linkQuota.remainingGuests > 0 && (
          <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-[#E5DED1] p-5 sm:p-6 space-y-5 shadow-sm">
            {/* Guest Quota Progress */}
            <div className="p-3.5 rounded-2xl bg-[#1C1814] text-[#FAF7EF] flex items-center justify-between text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-[#DFBA69] font-bold">
                  Quota du lien
                </div>
                <div className="font-bold text-sm mt-0.5">
                  Voyageur {Math.min(linkQuota.submittedCount + 1, linkQuota.maxGuests)} sur {linkQuota.maxGuests}
                </div>
              </div>
              <span className="px-3 py-1 rounded-full bg-[#DFBA69] text-[#1C1814] font-bold text-xs">
                {linkQuota.remainingGuests} restant{linkQuota.remainingGuests > 1 ? "s" : ""}
              </span>
            </div>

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

            {/* 1. Select Address / Apartment */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                1. Adresse / Appartement du bâtiment *
              </label>
              <select
                required
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="w-full min-h-[54px] px-4 rounded-2xl border border-[#E5DED1] bg-white text-sm font-bold focus:ring-2 focus:ring-[#76531E] focus:outline-none"
              >
                <option value="">Sélectionner une adresse...</option>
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

            {/* 3. Rear Camera On-Device Automatic Scan */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-[#6E655B]">
                3. Lecteur automatique (Caméra arrière)
              </label>

              {!cameraOpen ? (
                <button
                  type="button"
                  onClick={handleOpenCamera}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-dashed border-[#76531E]/50 bg-[#FAF7EF] text-[#76531E] font-bold text-sm flex items-center justify-center gap-2"
                >
                  <Camera className="w-5 h-5" />
                  <span>Ouvrir la caméra (Scan automatique)</span>
                </button>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative rounded-2xl overflow-hidden bg-black">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="w-full aspect-[4/3] object-cover"
                    />
                    {/* Alignment guide overlay */}
                    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-3">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/70 text-[11px] font-bold text-[#DFBA69]">
                          {isAutoScanning ? (
                            <>
                              <RefreshCw className="w-3 h-3 animate-spin" />
                              Scan automatique actif...
                            </>
                          ) : (
                            "Scan en pause"
                          )}
                        </span>
                      </div>
                      <div className="border-2 border-dashed border-[#DFBA69]/90 rounded-xl h-20 bg-[#DFBA69]/5 flex items-end justify-center pb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-black/65 px-2 py-0.5 rounded">
                          {documentType === "passport"
                            ? "Alignez le bas du passeport (zone MRZ)"
                            : "Alignez la carte CIN dans le cadre"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {scanPausedError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs space-y-2">
                      <div className="flex items-start gap-2 font-semibold">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{scanPausedError}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={handleRetryAutoScan}
                          className="flex-1 min-h-[40px] rounded-lg bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Réessayer le scan
                        </button>
                        <button
                          type="button"
                          onClick={stopCamera}
                          className="flex-1 min-h-[40px] rounded-lg bg-white border border-red-200 text-red-800 font-bold text-xs"
                        >
                          Saisir manuellement
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="min-h-[48px] rounded-xl border border-[#E5DED1] font-bold text-xs"
                    >
                      Saisie manuelle
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureAndOcr}
                      className="min-h-[48px] rounded-xl bg-[#1C1814] text-[#DFBA69] font-bold text-xs"
                    >
                      Capturer maintenant
                    </button>
                  </div>
                </div>
              )}

              {ocrNotice && (
                <div
                  className={`p-3 rounded-xl border text-xs font-medium flex items-start gap-2 ${
                    ocrNotice.type === "error"
                      ? "bg-amber-50 border-amber-200 text-amber-900"
                      : ocrNotice.type === "success"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : "bg-blue-50 border-blue-200 text-blue-900"
                  }`}
                >
                  {ocrNotice.type === "error" ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : ocrNotice.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <RefreshCw className="w-4 h-4 shrink-0 mt-0.5 animate-spin" />
                  )}
                  <span>{ocrNotice.text}</span>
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
            {linkQuota.remainingGuests > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setReceiptCode("");
                  setReceiptDuplicate(false);
                  setPhase("ready");
                }}
                className="w-full min-h-[54px] rounded-2xl bg-[#1C1814] text-[#DFBA69] font-bold text-sm"
              >
                Scanner le voyageur suivant ({linkQuota.remainingGuests} restant{linkQuota.remainingGuests > 1 ? "s" : ""})
              </button>
            ) : (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                Tous les passeports prévus ({linkQuota.submittedCount} / {linkQuota.maxGuests}) ont été envoyés. En attente de validation par l&apos;administrateur.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
