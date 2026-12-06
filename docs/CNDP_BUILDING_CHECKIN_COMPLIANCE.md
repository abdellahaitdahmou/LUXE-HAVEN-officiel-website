# CNDP & Moroccan Hospitality Compliance — Building Check-in Module

> **IMPORTANT:** Real guest identity intake is **OFF by default** (`BUILDING_CHECKIN_LIVE_ENABLED=false`).  
> Only **Demo Mode** (fictional passport/CIN samples) is enabled until the steps below are completed and approved.

---

## 1. Moroccan CNDP Approval (Law 09-08)
Under **Moroccan Law No. 09-08** on the protection of individuals with regard to the processing of personal data, collecting and storing guest passport / CIN numbers for tourist accommodation requires:
1. **Prior Declaration / Authorization with CNDP** (*Commission Nationale de contrôle de la protection des Données à caractère Personnel*):
   - File the appropriate declaration/authorization for **Guest Arrival & Security Intake** (`Gestion des arrivées et fiches de police`), specifying:
     - Data controller: **Luxe Haven** (`service@luxehaven.ma`)
     - Purpose: Physical building security verification and legal tourist accommodation registration
     - Categories of data: Guest full name, document type (`passport` / `national_id`), encrypted document number, arrival timestamp, assigned apartment
     - Recipients: Authorized Luxe Haven managers (`admin` role only) and competent Moroccan authorities when declared
     - Security measures: Cryptographic guard tokens (SHA-256 hashed), building-scoped 30-min sessions, AES-256-GCM encryption at rest, masked display by default, audited unmasked reveal/export, zero retention of document photos or raw OCR output.
2. **Guest Information Notice**:
   - Inform guests at booking and arrival of their rights of access, rectification, and opposition under Law 09-08.

---

## 2. Intake Fields vs. Complete Official Declaration
The mobile guard screen extracts **only 2 intake fields** to minimize data exposure at the building entrance:
- `fullName` (Nom complet)
- `documentNumber` (Numéro du passeport ou de la CIN)

**These 2 intake fields are NOT the complete official police/tourist declaration.**  
Under Moroccan tourist accommodation regulations (**Law 42-18 / Dahir 1-15-86**), a complete official filing typically requires additional fields collected separately during guest onboarding / WhatsApp verification:
- Nationality (*Nationalité*)
- Date and place of birth (*Date et lieu de naissance*)
- Document issue date, issuing authority, and expiry date
- Date of entry into Morocco (for international travelers)
- Home address / country of residence
- Arrival and departure dates & exact residence address
- Marriage certificate verification (where required for Moroccan mixed groups)

---

## 3. Data Retention & Non-Retention Rules
- **Photos & Raw OCR Output**: **0 seconds** — camera streams stop immediately after frame capture, canvas pixels are cleared in-memory, and raw OCR strings are discarded immediately. Never uploaded or persisted.
- **Browser Storage**: Zero identity fields are written to `localStorage`, `sessionStorage`, analytics, or logs.
- **Server Retention**:
  - Encrypted `document_number_enc` should be purged or anonymized once the statutory retention period / stay + official filing audit window expires.
  - `building_checkin_audit_logs` retain who revealed or exported unmasked document numbers and when.

---

## 4. Official Reporting Method (Manual Declaration Only)
- Luxe Haven **does NOT** send automatic emails to police and **does NOT** integrate with **STDN** unless an official, authorized integration is explicitly implemented and approved.
- Workflow:
  1. Guard submits arrival → status starts as **`Received`** (`received`).
  2. Manager reviews in `/admin/building-checkin?tab=checkins` (can mark **`Needs review`** if a field needs follow-up).
  3. Manager completes the official declaration through the authorized authority portal/process and obtains an official receipt/filing reference.
  4. Manager enters that reference in **Record Official Filing** to mark the check-in **`Declared`** (`declared`).

---

## 5. Checklist Before Enabling `BUILDING_CHECKIN_LIVE_ENABLED=true`
- [ ] CNDP filing/authorization approved and archived.
- [ ] Database migration `supabase/migrations/20261205000000_building_checkin.sql` applied.
- [ ] Strong `BUILDING_CHECKIN_ENC_KEY` (32+ random bytes) set in environment variables.
- [ ] Retention purge policy scheduled.
- [ ] Official reporting SOP trained for all `admin` managers.
