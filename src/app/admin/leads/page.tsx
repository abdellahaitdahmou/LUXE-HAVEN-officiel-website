"use client";

import React, { useState, useEffect, useMemo } from "react";
import { db, OwnerInquiry } from "@/lib/store/database";
import {
  UserCheck,
  Phone,
  Mail,
  MapPin,
  Building2,
  Sparkles,
  CheckCircle2,
  Clock,
} from "lucide-react";

export default function AdminLeadsPage() {
  const [leads, setLeads] = useState<OwnerInquiry[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | OwnerInquiry["status"]>("all");

  useEffect(() => {
    const syncState = () => setLeads([...db.getOwnerInquiries()]);
    syncState();
    return db.subscribe(syncState);
  }, []);

  const handleUpdateStatus = (id: string, status: OwnerInquiry["status"]) => {
    db.updateOwnerInquiryStatus(id, status);
    setLeads([...db.getOwnerInquiries()]);
  };

  const statusColors = {
    new: "bg-blue-100 text-blue-800 border-blue-200",
    contacted: "bg-amber-100 text-amber-800 border-amber-200",
    qualified: "bg-purple-100 text-purple-800 border-purple-200",
    closed: "bg-emerald-100 text-emerald-800 border-emerald-200",
  };

  const counts = useMemo(() => {
    return {
      total: leads.length,
      new: leads.filter((l) => l.status === "new").length,
      qualified: leads.filter((l) => l.status === "qualified").length,
      closed: leads.filter((l) => l.status === "closed").length,
      units: leads.reduce((s, l) => s + (Number(l.unitsCount) || 1), 0),
    };
  }, [leads]);

  const filtered = leads.filter((l) => (statusFilter === "all" ? true : l.status === statusFilter));

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-8">
      {/* Header */}
      <div className="bg-white rounded-3xl border border-brand-stone p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-brand-charcoal">
            Property Owner Acquisition Pipeline
          </h1>
          <p className="text-xs text-brand-taupe mt-1">
            Inquiries from Moroccan villa and apartment owners seeking Luxe Haven property management.
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-full bg-brand-ivory border border-brand-stone text-xs font-bold text-brand-bronze">
          Source: List Your Property Funnel
        </span>
      </div>

      {/* Pipeline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Total Leads
            </div>
            <div className="text-2xl font-bold text-brand-charcoal mt-1">{counts.total}</div>
          </div>
          <UserCheck className="w-6 h-6 text-brand-bronze" />
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              New Inquiries
            </div>
            <div className="text-2xl font-bold text-blue-700 mt-1">{counts.new}</div>
          </div>
          <Clock className="w-6 h-6 text-blue-600" />
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Closed Partners
            </div>
            <div className="text-2xl font-bold text-emerald-700 mt-1">{counts.closed}</div>
          </div>
          <CheckCircle2 className="w-6 h-6 text-emerald-600" />
        </div>

        <div className="bg-white rounded-2xl p-4 border border-brand-stone shadow-xs flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-brand-taupe">
              Pipeline Units
            </div>
            <div className="text-2xl font-bold text-brand-bronze mt-1">{counts.units}</div>
          </div>
          <Building2 className="w-6 h-6 text-brand-bronze" />
        </div>
      </div>

      {/* Leads Table */}
      <div className="bg-white rounded-3xl border border-brand-stone shadow-xs overflow-hidden">
        <div className="p-4 border-b border-brand-stone flex flex-wrap justify-between items-center gap-3">
          <div className="flex flex-wrap items-center bg-brand-ivory p-1 rounded-xl border border-brand-stone/80">
            {[
              { id: "all", label: `All (${counts.total})` },
              { id: "new", label: `New (${counts.new})` },
              { id: "contacted", label: "Contacted" },
              { id: "qualified", label: `Qualified (${counts.qualified})` },
              { id: "closed", label: `Closed (${counts.closed})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? "bg-brand-charcoal text-brand-gold shadow-xs"
                    : "text-brand-taupe hover:text-brand-charcoal"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-bold text-brand-charcoal">
            Showing {filtered.length} Owner Lead{filtered.length !== 1 ? "s" : ""}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-brand-ivory text-brand-charcoal border-b border-brand-stone font-bold uppercase text-[10px] tracking-wider">
                <th className="p-4">Owner Name</th>
                <th className="p-4">Contact Info</th>
                <th className="p-4">City</th>
                <th className="p-4">Property Type</th>
                <th className="p-4">Units</th>
                <th className="p-4">Status Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-stone/60">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-xs text-brand-taupe">
                    <Sparkles className="w-7 h-7 text-brand-bronze mx-auto mb-2 opacity-60" />
                    No property owner inquiries in this stage yet. Submissions from the &ldquo;List Your Property&rdquo; page appear here automatically.
                  </td>
                </tr>
              ) : (
                filtered.map((lead) => (
                  <tr key={lead.id} className="hover:bg-brand-ivory/50 transition-colors">
                    <td className="p-4 font-bold text-brand-charcoal">
                      {lead.name}
                      {lead.notes && (
                        <div className="text-[10px] text-brand-taupe font-normal mt-0.5 line-clamp-1">
                          {lead.notes}
                        </div>
                      )}
                    </td>
                    <td className="p-4 text-brand-taupe space-y-0.5">
                      <div className="flex items-center gap-1.5 font-medium text-brand-charcoal">
                        <Phone className="w-3 h-3 text-brand-bronze" />
                        <span>{lead.phone}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px]">
                        <Mail className="w-3 h-3 text-brand-taupe" />
                        <span>{lead.email}</span>
                      </div>
                    </td>
                    <td className="p-4 font-medium text-brand-charcoal">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-brand-bronze" />
                        <span>{lead.city}</span>
                      </div>
                    </td>
                    <td className="p-4 font-semibold text-brand-charcoal">{lead.propertyType}</td>
                    <td className="p-4 font-bold font-sans">
                      {lead.unitsCount} Unit{lead.unitsCount > 1 ? "s" : ""}
                    </td>
                    <td className="p-4">
                      <select
                        value={lead.status}
                        onChange={(e) => handleUpdateStatus(lead.id, e.target.value as any)}
                        className={`px-3 py-1.5 min-h-[36px] rounded-xl border text-xs font-bold uppercase cursor-pointer focus:outline-none ${statusColors[lead.status]}`}
                      >
                        <option value="new">New Inquiry</option>
                        <option value="contacted">Contacted</option>
                        <option value="qualified">Qualified</option>
                        <option value="closed">Closed / Partner</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
