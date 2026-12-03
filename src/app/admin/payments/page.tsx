"use client";

import React, { useState, useEffect, useMemo } from "react";
import { db, CmiTransaction } from "@/lib/store/database";
import {
  CreditCard,
  RotateCcw,
  Search,
  CheckCircle2,
  Download,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";

export default function AdminPaymentsPage() {
  const [transactions, setTransactions] = useState<CmiTransaction[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "captured" | "initiated" | "refunded">("all");
  const [refundDialogTx, setRefundDialogTx] = useState<CmiTransaction | null>(null);
  const [refundAmount, setRefundAmount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    const syncState = () => {
      setTransactions([...db.getAllCmiTransactions()]);
    };
    syncState();
    return db.subscribe(syncState);
  }, []);

  const handleOpenRefund = (tx: CmiTransaction) => {
    setRefundDialogTx(tx);
    setRefundAmount(tx.amountMad);
  };

  const handleExecuteRefund = async () => {
    if (!refundDialogTx) return;
    setIsProcessing(true);
    try {
      const res = await fetch("/api/cmi/refund", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: refundDialogTx.reservationId,
          amount: refundAmount,
        }),
      });

      if (res.ok) {
        setSuccessNotice(`Refund of ${refundAmount} MAD processed and reconciled.`);
        db.updateCmiTransaction(refundDialogTx.id, {
          status: refundAmount >= refundDialogTx.amountMad ? "refunded" : "captured",
          refundedAmountMad: refundAmount,
        });
        setTransactions([...db.getAllCmiTransactions()]);
        setRefundDialogTx(null);
        setTimeout(() => setSuccessNotice(null), 4000);
      }
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsProcessing(false);
    }
  };

  const metrics = useMemo(() => {
    const captured = transactions
      .filter((t) => t.status === "captured")
      .reduce((s, t) => s + Number(t.amountMad || 0), 0);
    const refunded = transactions.reduce((s, t) => s + Number(t.refundedAmountMad || 0), 0);
    return {
      captured,
      refunded,
      net: Math.max(0, captured - refunded),
    };
  }, [transactions]);

  const filtered = transactions.filter((t) => {
    if (statusFilter !== "all" && t.status !== statusFilter) return false;
    if (
      search &&
      !t.merchantReference.toLowerCase().includes(search.toLowerCase()) &&
      !t.cmiOid.toLowerCase().includes(search.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleExportCsv = () => {
    const rows = [
      ["Merchant Ref", "CMI Trans ID", "Amount (MAD)", "Auth Code", "Status", "Refunded (MAD)"],
      ...filtered.map((t) => [
        t.merchantReference,
        t.cmiTransId || "N/A",
        String(t.amountMad),
        t.authCode || "N/A",
        t.status,
        String(t.refundedAmountMad || 0),
      ]),
    ];
    const csv =
      "data:text/csv;charset=utf-8," +
      rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const link = document.createElement("a");
    link.href = encodeURI(csv);
    link.download = `luxe-haven-cmi-reconciliation.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            CMI Merchant Payment Reconciliation
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Centre Monétique Interbancaire (CMI) 3D Secure Moroccan transactions and refund logs.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="btn-luxe-secondary px-4 h-[42px] min-h-[42px] rounded-xl text-xs"
        >
          <Download className="w-3.5 h-3.5 text-brand-bronze" />
          <span>Export Reconciliation CSV</span>
        </button>
      </div>

      {successNotice && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successNotice}</span>
        </div>
      )}

      {/* Gateway & Volume KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
            CMI Gateway Status
          </div>
          <div className="text-base font-bold text-brand-charcoal mt-1.5 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>3D Secure Active</span>
          </div>
          <div className="text-[11px] text-brand-taupe mt-1">Merchant ID: 600001234 • ISO 504 MAD</div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Captured Volume
            </div>
            <div className="text-2xl font-bold text-emerald-700 font-sans mt-1">
              {Math.round(metrics.captured).toLocaleString("en-US")} MAD
            </div>
            <div className="text-[11px] text-brand-taupe mt-1">Verified CMI settlements</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Refunded Total
            </div>
            <div className="text-2xl font-bold text-rose-700 font-sans mt-1">
              {Math.round(metrics.refunded).toLocaleString("en-US")} MAD
            </div>
            <div className="text-[11px] text-brand-taupe mt-1">Processed CMI reversals</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center">
            <RotateCcw className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-brand-stone shadow-xs flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Net Settled (MAD)
            </div>
            <div className="text-2xl font-bold text-brand-bronze font-sans mt-1">
              {Math.round(metrics.net).toLocaleString("en-US")} MAD
            </div>
            <div className="text-[11px] text-brand-taupe mt-1">LUXE HAVEN SARL</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-brand-bronze flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-3xl border border-brand-stone shadow-xs overflow-hidden">
        <div className="p-4 border-b border-brand-stone flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-64">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-brand-taupe" />
              <input
                type="text"
                placeholder="Search reference or OID..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 min-h-[40px] border border-brand-stone rounded-xl text-xs focus:outline-none"
              />
            </div>

            <div className="flex items-center bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
              {[
                { id: "all", label: "All" },
                { id: "captured", label: "Captured" },
                { id: "initiated", label: "Initiated" },
                { id: "refunded", label: "Refunded" },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStatusFilter(st.id as any)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    statusFilter === st.id
                      ? "bg-brand-charcoal text-brand-gold shadow-xs"
                      : "text-brand-taupe hover:text-brand-charcoal"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs text-brand-taupe font-semibold">
            {filtered.length} of {transactions.length} Transactions
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-brand-ivory text-brand-charcoal border-b border-brand-stone font-bold uppercase text-[10px] tracking-wider">
                <th className="p-4">Merchant Ref (OID)</th>
                <th className="p-4">CMI Trans ID</th>
                <th className="p-4">Amount (MAD)</th>
                <th className="p-4">3DS Auth Code</th>
                <th className="p-4">Status</th>
                <th className="p-4">Refunded</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-stone/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-xs text-brand-taupe">
                    <ShieldCheck className="w-8 h-8 text-brand-bronze mx-auto mb-2 opacity-60" />
                    No CMI online transactions matching this filter. Direct website guest payments will appear here automatically.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => (
                  <tr key={tx.id} className="hover:bg-brand-ivory/50 transition-colors">
                    <td className="p-4 font-mono font-bold text-brand-charcoal">
                      {tx.merchantReference}
                    </td>
                    <td className="p-4 font-mono text-brand-taupe">
                      {tx.cmiTransId || "N/A"}
                    </td>
                    <td className="p-4 font-bold text-brand-charcoal font-sans text-sm">
                      {Math.round(Number(tx.amountMad || 0)).toLocaleString("en-US")} MAD
                    </td>
                    <td className="p-4 font-mono text-xs text-emerald-800">
                      {tx.authCode || "N/A"}
                    </td>
                    <td className="p-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          tx.status === "captured"
                            ? "bg-emerald-100 text-emerald-800"
                            : tx.status === "refunded"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {tx.status}
                      </span>
                    </td>
                    <td className="p-4 font-sans text-brand-taupe">
                      {tx.refundedAmountMad > 0
                        ? `${Math.round(tx.refundedAmountMad).toLocaleString("en-US")} MAD`
                        : "0 MAD"}
                    </td>
                    <td className="p-4 text-right">
                      {tx.status === "captured" && (
                        <button
                          type="button"
                          onClick={() => handleOpenRefund(tx)}
                          className="px-3 py-1.5 min-h-[34px] rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Refund</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Refund Modal */}
      {refundDialogTx && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-brand-stone space-y-4">
            <h3 className="font-serif text-lg font-bold text-brand-charcoal">
              Process CMI Gateway Refund
            </h3>
            <p className="text-xs text-brand-taupe">
              Refund for Order <strong>{refundDialogTx.merchantReference}</strong>.
            </p>

            <div>
              <label className="block text-xs font-semibold text-brand-charcoal mb-1">
                Refund Amount (MAD)
              </label>
              <input
                type="number"
                max={refundDialogTx.amountMad}
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 border border-brand-stone rounded-xl text-sm font-bold text-brand-charcoal"
              />
              <span className="text-[10px] text-brand-taupe mt-1 block">
                Original amount: {refundDialogTx.amountMad} MAD
              </span>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundDialogTx(null)}
                className="px-4 py-2 min-h-[42px] rounded-xl border border-brand-stone text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteRefund}
                disabled={isProcessing}
                className="px-5 py-2 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {isProcessing ? "Processing..." : "Confirm Refund"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
