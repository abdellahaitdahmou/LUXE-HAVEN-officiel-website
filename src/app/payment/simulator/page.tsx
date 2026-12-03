"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { ShieldCheck, Lock, CreditCard, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";

function CmiSimulatorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const oid = searchParams.get("oid") || "LXH-TEST-0001";
  const amount = searchParams.get("amount") || "2500.00";
  const clientid = searchParams.get("clientid") || "600001234";
  const email = searchParams.get("email") || "guest@example.com";
  const billToName = searchParams.get("BillToName") || "Valued Guest";
  const okUrl = searchParams.get("okUrl") || `/payment/return?oid=${encodeURIComponent(oid)}&status=success`;
  const failUrl = searchParams.get("failUrl") || `/payment/return?oid=${encodeURIComponent(oid)}&status=failure`;

  // Form states
  const [cardNumber, setCardNumber] = useState("4000 1234 5678 9010");
  const [expiry, setExpiry] = useState("12/28");
  const [cvv, setCvv] = useState("123");
  const [nameOnCard, setNameOnCard] = useState(billToName);
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState("123456");
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fillTestCard = (type: "success" | "declined") => {
    if (type === "success") {
      setCardNumber("4000 1234 5678 9010");
      setErrorMessage(null);
    } else {
      setCardNumber("4000 0000 0000 0002");
      setErrorMessage("This test card simulates an insufficient funds / declined bank response.");
    }
  };

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cardNumber.endsWith("0002")) {
      // Simulate bank decline
      setIsProcessing(true);
      await fetch("/api/cmi/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oid,
          Response: "Declined",
          ProcReturnCode: "51",
          isSimulator: "true",
        }),
      });
      setTimeout(() => {
        router.push(failUrl);
      }, 1500);
      return;
    }

    // Step 2: 3D Secure OTP Challenge
    setOtpStep(true);
  };

  const handleVerifyOtp = async () => {
    setIsProcessing(true);
    try {
      // Call CMI server-to-server callback
      const authCode = "AUTH" + Math.floor(100000 + Math.random() * 900000);
      const transId = "CMI-" + Date.now();

      await fetch("/api/cmi/callback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          oid,
          Response: "Approved",
          ProcReturnCode: "00",
          AuthCode: authCode,
          TransId: transId,
          amount,
          currency: "504",
          isSimulator: "true",
        }),
      });

      // Redirect guest back to Luxe Haven return page
      setTimeout(() => {
        router.push(okUrl);
      }, 1000);
    } catch (err: any) {
      console.error(err);
      setIsProcessing(false);
      setErrorMessage("Simulation callback error: " + err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col justify-between font-sans">
      {/* Top Banner Notice */}
      <div className="bg-amber-600 text-white text-xs py-2 px-4 text-center font-medium flex items-center justify-center gap-2">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>
          <strong>CMI TEST ADAPTER SIMULATOR:</strong> Emulating Centre Monétique Interbancaire Maroc 3D Secure Gateway.
        </span>
      </div>

      {/* Main CMI Card Container */}
      <div className="max-w-xl w-full mx-auto p-4 sm:p-6 my-auto">
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          {/* CMI Official Style Header */}
          <div className="bg-[#0D2137] text-white p-6 flex items-center justify-between border-b border-slate-700">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xl font-bold tracking-tight text-white">CMI</span>
                <span className="text-xs text-slate-300 font-light border-l border-slate-500 pl-2">
                  Centre Monétique Interbancaire
                </span>
              </div>
              <div className="text-xs text-amber-300 mt-1 font-mono">
                Merchant: LUXE HAVEN SARL
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-300 uppercase tracking-wider">Amount Due</div>
              <div className="text-2xl font-bold text-white font-mono">{amount} MAD</div>
            </div>
          </div>

          {/* Body */}
          <div className="p-6 sm:p-8 space-y-6">
            {/* Order info summary */}
            <div className="flex justify-between items-center text-xs py-2 px-3 bg-slate-50 rounded-lg border border-slate-200">
              <span className="text-slate-500">Order Reference:</span>
              <span className="font-mono font-bold text-slate-800">{oid}</span>
            </div>

            {!otpStep ? (
              /* Card entry form */
              <form onSubmit={handlePay} className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-xs font-bold uppercase text-slate-700">Card Number</label>
                    <div className="flex gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() => fillTestCard("success")}
                        className="text-emerald-700 underline font-semibold hover:text-emerald-900"
                      >
                        [Test Success]
                      </button>
                      <button
                        type="button"
                        onClick={() => fillTestCard("declined")}
                        className="text-rose-700 underline font-semibold hover:text-rose-900"
                      >
                        [Test Decline]
                      </button>
                    </div>
                  </div>
                  <div className="relative">
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      required
                      className="w-full min-h-[48px] px-4 border border-slate-300 rounded-xl text-sm font-mono tracking-wider focus:ring-2 focus:ring-[#0D2137] focus:outline-none"
                    />
                    <CreditCard className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                      Expiration Date
                    </label>
                    <input
                      type="text"
                      value={expiry}
                      onChange={(e) => setExpiry(e.target.value)}
                      placeholder="MM/YY"
                      required
                      className="w-full min-h-[48px] px-4 border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-[#0D2137] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                      Security Code (CVV)
                    </label>
                    <input
                      type="password"
                      maxLength={4}
                      value={cvv}
                      onChange={(e) => setCvv(e.target.value)}
                      required
                      className="w-full min-h-[48px] px-4 border border-slate-300 rounded-xl text-sm font-mono focus:ring-2 focus:ring-[#0D2137] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Cardholder Name
                  </label>
                  <input
                    type="text"
                    value={nameOnCard}
                    onChange={(e) => setNameOnCard(e.target.value)}
                    required
                    className="w-full min-h-[48px] px-4 border border-slate-300 rounded-xl text-sm font-medium focus:ring-2 focus:ring-[#0D2137] focus:outline-none"
                  />
                </div>

                {errorMessage && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isProcessing}
                  className="w-full min-h-[50px] bg-[#0D2137] hover:bg-[#143254] text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                >
                  <Lock className="w-4 h-4 text-amber-300" />
                  <span>Confirm & Proceed to 3D Secure</span>
                </button>
              </form>
            ) : (
              /* 3D Secure OTP Challenge Screen */
              <div className="space-y-4 animate-in fade-in">
                <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs text-blue-900 space-y-2">
                  <div className="font-bold flex items-center gap-1.5 text-blue-950">
                    <ShieldCheck className="w-4 h-4 text-blue-600" />
                    <span>3D Secure Bank Verification</span>
                  </div>
                  <p>
                    A verification SMS passcode was simulated for this transaction of{" "}
                    <strong>{amount} MAD</strong>.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase text-slate-700 mb-1">
                    Enter Verification Code (OTP)
                  </label>
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    className="w-full min-h-[48px] text-center text-xl font-mono tracking-[0.5em] font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-600 focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500 mt-1 block text-center">
                    Default simulator passcode: <strong>123456</strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  disabled={isProcessing}
                  className="w-full min-h-[50px] bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isProcessing ? "Authorizing CMI Bank Transaction..." : "Authenticate & Pay"}</span>
                </button>
              </div>
            )}
          </div>

          {/* Footer security badges */}
          <div className="bg-slate-50 px-6 py-4 border-t border-slate-200 flex flex-wrap items-center justify-between text-[11px] text-slate-500 gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>256-bit TLS Bank Encryption</span>
            </div>
            <div className="flex items-center gap-2 font-bold tracking-wider">
              <span>VISA SECURE</span>
              <span>•</span>
              <span>MASTERCARD ID CHECK</span>
            </div>
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-slate-400 pb-4">
        Centre Monétique Interbancaire S.A. • Boulevard d'Anfa, Casablanca, Morocco
      </div>
    </div>
  );
}

export default function CmiSimulatorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-100 p-12 text-center text-xs text-slate-500">Loading CMI Hosted 3D Secure Gateway...</div>}>
      <CmiSimulatorContent />
    </Suspense>
  );
}
