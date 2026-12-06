import crypto from "crypto";
import { db } from "@/lib/store/database";
import { getSupabaseAdmin } from "@/lib/supabase/client";
import {
  decryptDocumentNumber,
  encryptDocumentNumber,
  generateGuardToken,
  hashPasscode,
  hashToken,
  maskDocumentNumber,
  verifyPasscode,
} from "./crypto";

export interface BuildingRecord {
  id: string;
  name: string;
  city: string;
  address: string;
  notes?: string;
  propertyIds: string[];
  propertyLabels?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export type GuardLinkStatus = "active" | "approved" | "rotated" | "revoked" | "expired";

export interface GuardLinkRecord {
  id: string;
  buildingId: string;
  tokenHash: string;
  passcodeHash: string;
  label: string;
  maxGuests: number;
  submittedCount: number;
  status: GuardLinkStatus;
  expiresAt: string;
  lastUsedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdBy?: string;
  createdAt: string;
  revokedAt?: string;
}

export type CheckinStatus = "received" | "needs_review" | "declared";

export interface BuildingCheckinRecord {
  id: string;
  referenceCode: string;
  buildingId: string;
  propertyId: string;
  linkId?: string;
  idempotencyKey: string;
  documentType: "passport" | "national_id";
  fullName: string;
  documentNumberMasked: string;
  documentNumberEnc: string;
  status: CheckinStatus;
  ocrUsed: boolean;
  confirmedByGuard: boolean;
  isDemo: boolean;
  officialFilingRef?: string;
  declaredBy?: string;
  declaredAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CheckinAuditLog {
  id: string;
  checkinId: string;
  actorEmail: string;
  actorRole: string;
  action: "reveal_doc_number" | "export_csv" | "mark_declared" | "mark_needs_review" | "approve_checkin";
  details?: string;
  createdAt: string;
}

function trySupabaseSync(fn: () => Promise<any>) {
  if (typeof window !== "undefined") return;
  try {
    fn().catch(() => {});
  } catch {}
}

class BuildingCheckinStore {
  private buildings = new Map<string, BuildingRecord>();
  private links = new Map<string, GuardLinkRecord>();
  private checkins = new Map<string, BuildingCheckinRecord>();
  private idempotencyIndex = new Map<string, string>(); // idempotencyKey -> checkinId
  private auditLogs: CheckinAuditLog[] = [];
  private seeded = false;

  private ensureSeeded() {
    if (this.seeded) return;
    this.seeded = true;
    const now = new Date().toISOString();
    const allProps = db.getAllPropertiesAdmin();
    const fountyProps = allProps
      .filter((p) => p.name.toLowerCase().includes("founty") || p.city === "Agadir")
      .slice(0, 3)
      .map((p) => p.id);
    const tamraghtProps = allProps
      .filter((p) => p.city === "Tamraght")
      .slice(0, 2)
      .map((p) => p.id);

    this.buildings.set("BLD-AGADIR-ARWA", {
      id: "BLD-AGADIR-ARWA",
      name: "Résidence Arwa — Haut Founty",
      city: "Agadir",
      address: "Quartier Haut Founty, Agadir",
      notes: "Poste gardien entrée principale",
      propertyIds: fountyProps,
      createdAt: now,
      updatedAt: now,
    });

    this.buildings.set("BLD-TAMRAGHT-OCEAN", {
      id: "BLD-TAMRAGHT-OCEAN",
      name: "Résidence Océan — Tamraght",
      city: "Tamraght",
      address: "Route de Taghazout, Tamraght",
      notes: "Gardiennage 24/7",
      propertyIds: tamraghtProps,
      createdAt: now,
      updatedAt: now,
    });
  }

  // --- BUILDINGS ---
  listBuildings(): BuildingRecord[] {
    this.ensureSeeded();
    return Array.from(this.buildings.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  getBuilding(id: string): BuildingRecord | null {
    this.ensureSeeded();
    return this.buildings.get(id) || null;
  }

  createBuilding(input: {
    name: string;
    city: string;
    address?: string;
    notes?: string;
    propertyIds?: string[];
    propertyLabels?: Record<string, string>;
  }): BuildingRecord {
    this.ensureSeeded();
    const id = `BLD-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
    const now = new Date().toISOString();
    const record: BuildingRecord = {
      id,
      name: input.name.trim(),
      city: input.city.trim() || "Agadir",
      address: (input.address || "").trim(),
      notes: (input.notes || "").trim(),
      propertyIds: Array.from(new Set(input.propertyIds || [])),
      propertyLabels: input.propertyLabels || {},
      createdAt: now,
      updatedAt: now,
    };
    this.buildings.set(id, record);

    trySupabaseSync(async () => {
      const sb = getSupabaseAdmin();
      await sb.from("buildings").upsert({
        id: record.id,
        name: record.name,
        city: record.city,
        address: record.address || null,
        notes: record.notes || null,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
      if (record.propertyIds.length > 0) {
        await sb.from("building_properties").upsert(
          record.propertyIds.map((pid) => ({
            building_id: record.id,
            property_id: pid,
          }))
        );
      }
    });

    return record;
  }

  updateBuilding(
    id: string,
    updates: Partial<
      Pick<BuildingRecord, "name" | "city" | "address" | "notes" | "propertyIds" | "propertyLabels">
    >
  ): BuildingRecord | null {
    this.ensureSeeded();
    const existing = this.buildings.get(id);
    if (!existing) return null;

    const updated: BuildingRecord = {
      ...existing,
      name: updates.name !== undefined ? updates.name.trim() : existing.name,
      city: updates.city !== undefined ? updates.city.trim() : existing.city,
      address: updates.address !== undefined ? updates.address.trim() : existing.address,
      notes: updates.notes !== undefined ? updates.notes.trim() : existing.notes,
      propertyIds:
        updates.propertyIds !== undefined ? Array.from(new Set(updates.propertyIds)) : existing.propertyIds,
      propertyLabels:
        updates.propertyLabels !== undefined ? updates.propertyLabels : existing.propertyLabels,
      updatedAt: new Date().toISOString(),
    };
    this.buildings.set(id, updated);

    trySupabaseSync(async () => {
      const sb = getSupabaseAdmin();
      await sb
        .from("buildings")
        .update({
          name: updated.name,
          city: updated.city,
          address: updated.address || null,
          notes: updated.notes || null,
          updated_at: updated.updatedAt,
        })
        .eq("id", id);

      if (updates.propertyIds !== undefined) {
        await sb.from("building_properties").delete().eq("building_id", id);
        if (updated.propertyIds.length > 0) {
          await sb.from("building_properties").insert(
            updated.propertyIds.map((pid) => ({
              building_id: id,
              property_id: pid,
            }))
          );
        }
      }
    });

    return updated;
  }

  // --- GUARD LINKS ---
  listGuardLinks(buildingId?: string): Array<Omit<GuardLinkRecord, "passcodeHash" | "tokenHash">> {
    this.ensureSeeded();
    const nowMs = Date.now();
    const out: Array<Omit<GuardLinkRecord, "passcodeHash" | "tokenHash">> = [];
    this.links.forEach((link) => {
      if (buildingId && link.buildingId !== buildingId) return;
      const effectiveStatus: GuardLinkStatus =
        link.status === "active" && new Date(link.expiresAt).getTime() <= nowMs ? "expired" : link.status;
      const { passcodeHash: _p, tokenHash: _t, ...safe } = link;
      out.push({ ...safe, status: effectiveStatus });
    });
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getGuardLink(linkId: string): Omit<GuardLinkRecord, "passcodeHash" | "tokenHash"> | null {
    this.ensureSeeded();
    const link = this.links.get(linkId);
    if (!link) return null;
    const { passcodeHash: _p, tokenHash: _t, ...safe } = link;
    return safe;
  }

  async createGuardLink(input: {
    buildingId: string;
    label?: string;
    passcode?: string;
    maxGuests?: number;
    expiresInHours?: number;
    createdBy?: string;
  }): Promise<{ link: Omit<GuardLinkRecord, "passcodeHash" | "tokenHash">; rawToken: string; passcode: string }> {
    this.ensureSeeded();
    const building = this.buildings.get(input.buildingId);
    if (!building) throw new Error("Building not found");

    const rawToken = generateGuardToken();
    const tokenHash = hashToken(rawToken);
    const passcode =
      (input.passcode && input.passcode.trim().length >= 4 && input.passcode.trim()) ||
      String(crypto.randomInt(100000, 999999));
    const passcodeHash = await hashPasscode(passcode);

    const maxGuests = Math.max(1, Math.min(50, Math.floor(Number(input.maxGuests || 1))));
    // Valid until admin approves (use 1-year safety ceiling unless admin sets shorter/expires)
    const hours = Math.max(1, Math.min(24 * 365, Number(input.expiresInHours || 24 * 365)));
    const now = new Date();
    const expiresAt = new Date(now.getTime() + hours * 3600 * 1000).toISOString();

    const record: GuardLinkRecord = {
      id: `LNK-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
      buildingId: building.id,
      tokenHash,
      passcodeHash,
      label: (input.label || "Poste Gardien").trim(),
      maxGuests,
      submittedCount: 0,
      status: "active",
      expiresAt,
      createdBy: input.createdBy || "admin",
      createdAt: now.toISOString(),
    };

    this.links.set(record.id, record);

    trySupabaseSync(async () => {
      await getSupabaseAdmin().from("building_guard_links").insert({
        id: record.id,
        building_id: record.buildingId,
        token_hash: record.tokenHash,
        passcode_hash: record.passcodeHash,
        label: record.label,
        max_guests: record.maxGuests,
        submitted_count: record.submittedCount,
        status: record.status,
        expires_at: record.expiresAt,
        created_by: record.createdBy,
        created_at: record.createdAt,
      });
    });

    const { passcodeHash: _p, tokenHash: _t, ...safe } = record;
    return { link: safe, rawToken, passcode };
  }

  validateRawToken(rawToken: string): {
    valid: boolean;
    reason?: "not_found" | "approved" | "revoked" | "rotated" | "expired";
    link?: GuardLinkRecord;
    building?: BuildingRecord;
  } {
    this.ensureSeeded();
    const targetHash = hashToken(rawToken);
    let found: GuardLinkRecord | undefined;
    this.links.forEach((l) => {
      if (l.tokenHash === targetHash) found = l;
    });

    if (!found) return { valid: false, reason: "not_found" };
    if (found.status === "approved") return { valid: false, reason: "approved" };
    if (found.status === "revoked") return { valid: false, reason: "revoked" };
    if (found.status === "rotated") return { valid: false, reason: "rotated" };
    if (found.status === "expired" || new Date(found.expiresAt).getTime() <= Date.now()) {
      found.status = "expired";
      return { valid: false, reason: "expired" };
    }

    const building = this.buildings.get(found.buildingId);
    if (!building) return { valid: false, reason: "not_found" };

    return { valid: true, link: found, building };
  }

  isLinkActive(linkId: string, buildingId: string): boolean {
    this.ensureSeeded();
    const link = this.links.get(linkId);
    if (!link) return false;
    if (link.buildingId !== buildingId) return false;
    if (link.status !== "active") return false;
    if (new Date(link.expiresAt).getTime() <= Date.now()) {
      link.status = "expired";
      return false;
    }
    return true;
  }

  async verifyLinkPasscode(linkId: string, passcode: string): Promise<boolean> {
    const link = this.links.get(linkId);
    if (!link || link.status !== "active") return false;
    if (new Date(link.expiresAt).getTime() <= Date.now()) return false;
    const ok = await verifyPasscode(passcode, link.passcodeHash);
    if (ok) {
      link.lastUsedAt = new Date().toISOString();
      trySupabaseSync(async () => {
        await getSupabaseAdmin()
          .from("building_guard_links")
          .update({ last_used_at: link.lastUsedAt })
          .eq("id", link.id);
      });
    }
    return ok;
  }

  touchLinkUsage(linkId: string) {
    const link = this.links.get(linkId);
    if (!link) return;
    link.lastUsedAt = new Date().toISOString();
    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_guard_links")
        .update({ last_used_at: link.lastUsedAt })
        .eq("id", link.id);
    });
  }

  async rotateGuardLink(
    linkId: string,
    actorEmail: string,
    newPasscode?: string
  ): Promise<{ link: Omit<GuardLinkRecord, "passcodeHash" | "tokenHash">; rawToken: string; passcode: string } | null> {
    this.ensureSeeded();
    const oldLink = this.links.get(linkId);
    if (!oldLink) return null;

    oldLink.status = "rotated";
    oldLink.revokedAt = new Date().toISOString();
    this.links.set(oldLink.id, oldLink);

    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_guard_links")
        .update({ status: "rotated", revoked_at: oldLink.revokedAt })
        .eq("id", oldLink.id);
    });

    return this.createGuardLink({
      buildingId: oldLink.buildingId,
      label: oldLink.label,
      maxGuests: oldLink.maxGuests,
      passcode: newPasscode,
      createdBy: actorEmail,
    });
  }

  updateLinkStatus(linkId: string, status: "revoked" | "expired"): Omit<GuardLinkRecord, "passcodeHash" | "tokenHash"> | null {
    this.ensureSeeded();
    const link = this.links.get(linkId);
    if (!link) return null;
    link.status = status;
    if (status === "revoked") link.revokedAt = new Date().toISOString();
    if (status === "expired") link.expiresAt = new Date(Date.now() - 1000).toISOString();
    this.links.set(link.id, link);

    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_guard_links")
        .update({
          status: link.status,
          expires_at: link.expiresAt,
          revoked_at: link.revokedAt || null,
        })
        .eq("id", link.id);
    });

    const { passcodeHash: _p, tokenHash: _t, ...safe } = link;
    return safe;
  }

  // --- CHECK-INS ---
  submitCheckin(input: {
    buildingId: string;
    propertyId: string;
    linkId?: string;
    idempotencyKey: string;
    documentType: "passport" | "national_id";
    fullName: string;
    documentNumber: string;
    ocrUsed: boolean;
    confirmedByGuard: boolean;
    isDemo: boolean;
  }): { checkin: Omit<BuildingCheckinRecord, "documentNumberEnc">; duplicate: boolean } {
    this.ensureSeeded();

    const existingId = this.idempotencyIndex.get(input.idempotencyKey);
    if (existingId && this.checkins.has(existingId)) {
      const existing = this.checkins.get(existingId)!;
      const { documentNumberEnc: _enc, ...safe } = existing;
      return { checkin: safe, duplicate: true };
    }

    const building = this.buildings.get(input.buildingId);
    if (!building) throw new Error("Building not found");
    if (!building.propertyIds.includes(input.propertyId)) {
      throw new Error("Property does not belong to this building");
    }

    if (input.linkId) {
      const link = this.links.get(input.linkId);
      if (!link || link.status !== "active") {
        throw new Error("Guard link is no longer active");
      }
      if (link.submittedCount >= link.maxGuests) {
        throw new Error(
          `Nombre maximum de voyageurs atteint (${link.submittedCount}/${link.maxGuests}) pour ce lien.`
        );
      }
      link.submittedCount += 1;
      link.lastUsedAt = new Date().toISOString();
      this.links.set(link.id, link);
      trySupabaseSync(async () => {
        await getSupabaseAdmin()
          .from("building_guard_links")
          .update({ submitted_count: link.submittedCount, last_used_at: link.lastUsedAt })
          .eq("id", link.id);
      });
    }

    const now = new Date().toISOString();
    const id = `BCHK-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
    const referenceCode = `CHK-${new Date().getFullYear()}-${crypto.randomInt(1000, 9999)}`;
    const masked = maskDocumentNumber(input.documentNumber);
    const enc = encryptDocumentNumber(input.documentNumber);

    const record: BuildingCheckinRecord = {
      id,
      referenceCode,
      buildingId: input.buildingId,
      propertyId: input.propertyId,
      linkId: input.linkId,
      idempotencyKey: input.idempotencyKey,
      documentType: input.documentType,
      fullName: input.fullName.trim().slice(0, 120),
      documentNumberMasked: masked,
      documentNumberEnc: enc,
      status: "received",
      ocrUsed: input.ocrUsed,
      confirmedByGuard: input.confirmedByGuard,
      isDemo: input.isDemo,
      createdAt: now,
      updatedAt: now,
    };

    this.checkins.set(id, record);
    this.idempotencyIndex.set(input.idempotencyKey, id);
    if (input.linkId) this.touchLinkUsage(input.linkId);

    trySupabaseSync(async () => {
      await getSupabaseAdmin().from("building_checkins").insert({
        id: record.id,
        reference_code: record.referenceCode,
        building_id: record.buildingId,
        property_id: record.propertyId,
        link_id: record.linkId || null,
        idempotency_key: record.idempotencyKey,
        document_type: record.documentType,
        full_name: record.fullName,
        document_number_masked: record.documentNumberMasked,
        document_number_enc: record.documentNumberEnc,
        status: record.status,
        ocr_used: record.ocrUsed,
        confirmed_by_guard: record.confirmedByGuard,
        is_demo: record.isDemo,
        created_at: record.createdAt,
        updated_at: record.updatedAt,
      });
    });

    const { documentNumberEnc: _enc, ...safe } = record;
    return { checkin: safe, duplicate: false };
  }

  listCheckins(filters?: {
    buildingId?: string;
    date?: string;
    status?: CheckinStatus;
  }): Array<Omit<BuildingCheckinRecord, "documentNumberEnc">> {
    this.ensureSeeded();
    const out: Array<Omit<BuildingCheckinRecord, "documentNumberEnc">> = [];
    this.checkins.forEach((c) => {
      if (filters?.buildingId && c.buildingId !== filters.buildingId) return;
      if (filters?.status && c.status !== filters.status) return;
      if (filters?.date && !c.createdAt.startsWith(filters.date)) return;
      const { documentNumberEnc: _enc, ...safe } = c;
      out.push(safe);
    });
    return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private recordAudit(log: Omit<CheckinAuditLog, "id" | "createdAt">) {
    const entry: CheckinAuditLog = {
      id: `AUD-${crypto.randomBytes(5).toString("hex").toUpperCase()}`,
      createdAt: new Date().toISOString(),
      ...log,
    };
    this.auditLogs.unshift(entry);
    trySupabaseSync(async () => {
      await getSupabaseAdmin().from("building_checkin_audit_logs").insert({
        id: entry.id,
        checkin_id: entry.checkinId,
        actor_email: entry.actorEmail,
        actor_role: entry.actorRole,
        action: entry.action,
        details: entry.details || null,
        created_at: entry.createdAt,
      });
    });
    return entry;
  }

  revealDocumentNumber(
    checkinId: string,
    actor: { email: string; role: string }
  ): { documentNumber: string; audit: CheckinAuditLog } | null {
    if (actor.role !== "admin") {
      throw new Error("Forbidden: only authorized admins can reveal document numbers");
    }
    const rec = this.checkins.get(checkinId);
    if (!rec) return null;
    const documentNumber = decryptDocumentNumber(rec.documentNumberEnc);
    const audit = this.recordAudit({
      checkinId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "reveal_doc_number",
      details: `Revealed masked ${rec.documentNumberMasked}`,
    });
    return { documentNumber, audit };
  }

  exportCheckinsCsv(
    filters: { buildingId?: string; date?: string; status?: CheckinStatus },
    actor: { email: string; role: string },
    includeUnmasked = false
  ): string {
    if (actor.role !== "admin") {
      throw new Error("Forbidden: only authorized admins can export check-ins");
    }
    const items = this.listCheckins(filters);
    const header = [
      "Reference",
      "Building",
      "Property",
      "Type",
      "Full Name",
      "Document Number",
      "Status",
      "Official Filing Ref",
      "Mode",
      "Created At",
    ].join(",");

    const lines = items.map((item) => {
      const fullRec = this.checkins.get(item.id)!;
      const docVal = includeUnmasked
        ? decryptDocumentNumber(fullRec.documentNumberEnc)
        : item.documentNumberMasked;
      if (includeUnmasked) {
        this.recordAudit({
          checkinId: item.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "export_csv",
          details: "Exported CSV with unmasked document number",
        });
      }
      const bName = this.buildings.get(item.buildingId)?.name || item.buildingId;
      const pName = db.getPropertyById(item.propertyId)?.name || item.propertyId;
      return [
        item.referenceCode,
        bName,
        pName,
        item.documentType,
        item.fullName,
        docVal,
        item.status,
        item.officialFilingRef || "",
        item.isDemo ? "demo" : "live",
        item.createdAt,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",");
    });

    return [header, ...lines].join("\n");
  }

  markNeedsReview(
    checkinId: string,
    actor: { email: string; role: string }
  ): Omit<BuildingCheckinRecord, "documentNumberEnc"> | null {
    const rec = this.checkins.get(checkinId);
    if (!rec) return null;
    rec.status = "needs_review";
    rec.updatedAt = new Date().toISOString();
    this.checkins.set(rec.id, rec);
    this.recordAudit({
      checkinId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "mark_needs_review",
    });
    const { documentNumberEnc: _e, ...safe } = rec;
    return safe;
  }

  markDeclared(
    checkinId: string,
    officialFilingRef: string,
    actor: { email: string; role: string }
  ): Omit<BuildingCheckinRecord, "documentNumberEnc"> | null {
    if (actor.role !== "admin") {
      throw new Error("Forbidden: only a manager/admin can mark a check-in Declared");
    }
    const cleanRef = String(officialFilingRef || "").trim();
    if (cleanRef.length < 3) {
      throw new Error("An official filing reference is required to mark Declared");
    }
    const rec = this.checkins.get(checkinId);
    if (!rec) return null;
    rec.status = "declared";
    rec.officialFilingRef = cleanRef.slice(0, 100);
    rec.declaredBy = actor.email;
    rec.declaredAt = new Date().toISOString();
    rec.updatedAt = rec.declaredAt;
    this.checkins.set(rec.id, rec);

    this.recordAudit({
      checkinId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "mark_declared",
      details: `Official filing ref: ${rec.officialFilingRef}`,
    });

    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_checkins")
        .update({
          status: rec.status,
          official_filing_ref: rec.officialFilingRef,
          declared_by: rec.declaredBy,
          declared_at: rec.declaredAt,
          updated_at: rec.updatedAt,
        })
        .eq("id", rec.id);
    });

    const { documentNumberEnc: _e, ...safe } = rec;
    return safe;
  }

  approveCheckin(
    checkinId: string,
    actor: { email: string; role: string }
  ): {
    checkin: Omit<BuildingCheckinRecord, "documentNumberEnc">;
    linkClosed: boolean;
  } | null {
    if (actor.role !== "admin" && actor.role !== "ops") {
      throw new Error("Forbidden: only authorized staff can approve check-ins");
    }
    const rec = this.checkins.get(checkinId);
    if (!rec) return null;

    const now = new Date().toISOString();
    rec.approvedBy = actor.email;
    rec.approvedAt = now;
    rec.updatedAt = now;
    this.checkins.set(rec.id, rec);

    this.recordAudit({
      checkinId,
      actorEmail: actor.email,
      actorRole: actor.role,
      action: "approve_checkin",
      details: "Admin approved submitted guest document",
    });

    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_checkins")
        .update({
          approved_by: rec.approvedBy,
          approved_at: rec.approvedAt,
          updated_at: rec.updatedAt,
        })
        .eq("id", rec.id);
    });

    let linkClosed = false;
    if (rec.linkId) {
      const link = this.links.get(rec.linkId);
      if (link && link.status === "active") {
        const linkCheckins = Array.from(this.checkins.values()).filter((c) => c.linkId === link.id);
        const allApproved = linkCheckins.length > 0 && linkCheckins.every((c) => Boolean(c.approvedAt));
        if (allApproved && link.submittedCount >= link.maxGuests) {
          link.status = "approved";
          link.approvedBy = actor.email;
          link.approvedAt = now;
          this.links.set(link.id, link);
          linkClosed = true;
          trySupabaseSync(async () => {
            await getSupabaseAdmin()
              .from("building_guard_links")
              .update({
                status: "approved",
                approved_by: link.approvedBy,
                approved_at: link.approvedAt,
              })
              .eq("id", link.id);
          });
        }
      }
    }

    const { documentNumberEnc: _e, ...safe } = rec;
    return { checkin: safe, linkClosed };
  }

  approveGuardLink(
    linkId: string,
    actor: { email: string; role: string }
  ): Omit<GuardLinkRecord, "passcodeHash" | "tokenHash"> | null {
    if (actor.role !== "admin" && actor.role !== "ops") {
      throw new Error("Forbidden: only authorized staff can approve guard links");
    }
    this.ensureSeeded();
    const link = this.links.get(linkId);
    if (!link) return null;

    const now = new Date().toISOString();
    link.status = "approved";
    link.approvedBy = actor.email;
    link.approvedAt = now;
    this.links.set(link.id, link);

    // Also mark all unapproved check-ins from this link as approved
    this.checkins.forEach((rec) => {
      if (rec.linkId === link.id && !rec.approvedAt) {
        rec.approvedBy = actor.email;
        rec.approvedAt = now;
        rec.updatedAt = now;
        this.checkins.set(rec.id, rec);
        this.recordAudit({
          checkinId: rec.id,
          actorEmail: actor.email,
          actorRole: actor.role,
          action: "approve_checkin",
          details: `Approved via guard link ${link.id}`,
        });
      }
    });

    trySupabaseSync(async () => {
      await getSupabaseAdmin()
        .from("building_guard_links")
        .update({
          status: "approved",
          approved_by: link.approvedBy,
          approved_at: link.approvedAt,
        })
        .eq("id", link.id);
    });

    const { passcodeHash: _p, tokenHash: _t, ...safe } = link;
    return safe;
  }

  listAuditLogs(checkinId?: string): CheckinAuditLog[] {
    return checkinId
      ? this.auditLogs.filter((a) => a.checkinId === checkinId)
      : [...this.auditLogs];
  }
}

declare global {
  var __luxeHavenBuildingCheckinStore: BuildingCheckinStore | undefined;
}

export const buildingCheckinStore =
  global.__luxeHavenBuildingCheckinStore ||
  (global.__luxeHavenBuildingCheckinStore = new BuildingCheckinStore());
