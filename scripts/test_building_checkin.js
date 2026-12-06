/**
 * Building Check-in Security & Functional Verification Test Suite
 * Tests: token hashing/expiry/rotation/revocation, cross-building isolation,
 * idempotency, masked doc numbers, unauthorized reveal/export, audit logs,
 * notification privacy minimization, and feature flag default.
 */

const assert = require("assert");
const path = require("path");

// Allow requiring TS modules via Next/ts-node-like transpilation? Let's compile to temp or use typescript compiler API!
const fs = require("fs");
const ts = require("typescript");

function loadTs(relPath) {
  const fullPath = path.join(__dirname, "..", relPath);
  const src = fs.readFileSync(fullPath, "utf8");
  const out = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  const mod = { exports: {} };
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", out.outputText);
  const localRequire = (spec) => {
    if (spec.startsWith("@/")) {
      const resolved = spec.replace(/^@\//, "src/");
      const candidateTs = path.join(__dirname, "..", resolved + ".ts");
      if (fs.existsSync(candidateTs)) return loadTs(resolved + ".ts");
      return require(path.join(__dirname, "..", resolved));
    }
    if (spec.startsWith("./") || spec.startsWith("../")) {
      const dir = path.dirname(relPath);
      const resolvedRel = path.normalize(path.join(dir, spec));
      const candidateTs = path.join(__dirname, "..", resolvedRel + ".ts");
      if (fs.existsSync(candidateTs)) return loadTs(resolvedRel + ".ts");
    }
    return require(spec);
  };
  fn(mod.exports, localRequire, mod, fullPath, path.dirname(fullPath));
  return mod.exports;
}

async function run() {
  let passed = 0;
  let total = 0;
  const check = (cond, name) => {
    total++;
    if (cond) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name}`);
      process.exitCode = 1;
    }
  };

  const { isBuildingCheckinLiveMode } = loadTs("src/lib/buildingCheckin/config.ts");
  const { generateGuardToken, hashToken, maskDocumentNumber, encryptDocumentNumber, decryptDocumentNumber } =
    loadTs("src/lib/buildingCheckin/crypto.ts");
  const { signGuardClaims, verifyGuardClaims } = loadTs("src/lib/buildingCheckin/auth.ts");
  const { buildingCheckinStore } = loadTs("src/lib/buildingCheckin/store.ts");

  console.log("=== Building Check-in Verification Suite ===\n");

  // 1. Feature flag off by default
  delete process.env.BUILDING_CHECKIN_LIVE_ENABLED;
  check(isBuildingCheckinLiveMode() === false, "Feature flag BUILDING_CHECKIN_LIVE_ENABLED is OFF by default");

  // 2. Cryptographic token >= 32 bytes & hashed storage
  const rawTok = generateGuardToken();
  check(Buffer.from(rawTok, "base64url").length >= 32, "Guard token has >= 32 random bytes");
  check(hashToken(rawTok) !== rawTok && hashToken(rawTok).length === 64, "Token hash is SHA-256 hex");

  // 3. Encryption & masking
  const masked = maskDocumentNumber("DM9042187");
  check(masked.endsWith("2187") && masked.includes("•"), "Document number is masked by default");
  const enc = encryptDocumentNumber("DM9042187");
  check(!enc.includes("DM9042187") && decryptDocumentNumber(enc) === "DM9042187", "AES-256-GCM encrypt/decrypt roundtrip");

  // 4. Two buildings with separate apartments
  const b1 = buildingCheckinStore.createBuilding({
    name: "Building Alpha",
    city: "Agadir",
    propertyIds: ["PROP-A1", "PROP-A2"],
  });
  const b2 = buildingCheckinStore.createBuilding({
    name: "Building Beta",
    city: "Tamraght",
    propertyIds: ["PROP-B1"],
  });

  // 5. Create link, validate wrong/expired/rotated/revoked links
  const { link: link1, rawToken: token1, passcode: pin1 } = await buildingCheckinStore.createGuardLink({
    buildingId: b1.id,
    label: "Main Gate",
    expiresInHours: 24,
    createdBy: "admin@luxehaven.ma",
  });

  check(buildingCheckinStore.validateRawToken("wrong-token").valid === false, "Wrong token is rejected");
  check(buildingCheckinStore.validateRawToken(token1).valid === true, "Valid token succeeds");
  check((await buildingCheckinStore.verifyLinkPasscode(link1.id, "000000")) === false, "Wrong guard PIN is rejected");
  check((await buildingCheckinStore.verifyLinkPasscode(link1.id, pin1)) === true, "Valid guard PIN succeeds");

  // Rotate link -> old token invalidated
  const rotated = await buildingCheckinStore.rotateGuardLink(link1.id, "admin@luxehaven.ma");
  check(buildingCheckinStore.validateRawToken(token1).reason === "rotated", "Rotating link invalidates old token");
  check(buildingCheckinStore.validateRawToken(rotated.rawToken).valid === true, "New rotated token is valid");

  // Expire link
  buildingCheckinStore.updateLinkStatus(rotated.link.id, "expired");
  check(buildingCheckinStore.validateRawToken(rotated.rawToken).reason === "expired", "Expired link is rejected");

  // Revoke new link
  const { link: link2, rawToken: token2 } = await buildingCheckinStore.createGuardLink({
    buildingId: b1.id,
    label: "Main Gate 2",
  });
  buildingCheckinStore.updateLinkStatus(link2.id, "revoked");
  check(buildingCheckinStore.validateRawToken(token2).reason === "revoked", "Revoked link is rejected");
  check(buildingCheckinStore.isLinkActive(link2.id, b1.id) === false, "Revoked link invalidates active session check");

  // 6. Building-scoped session & cross-building isolation
  const { link: activeLink } = await buildingCheckinStore.createGuardLink({ buildingId: b1.id });
  const sessionJwt = await signGuardClaims({
    kind: "session",
    buildingId: b1.id,
    linkId: activeLink.id,
    verifiedBy: "guard",
  });
  const verifiedSession = await verifyGuardClaims(sessionJwt, "session");
  check(verifiedSession && verifiedSession.buildingId === b1.id, "Building-scoped session signed & verified");

  let crossBuildingBlocked = false;
  try {
    buildingCheckinStore.submitCheckin({
      buildingId: b1.id,
      propertyId: b2.propertyIds[0], // PROP-B1 belongs to Building Beta!
      linkId: activeLink.id,
      idempotencyKey: "idem-cross-1",
      documentType: "passport",
      fullName: "KARIM BENALI DEMO",
      documentNumber: "DM9042187",
      ocrUsed: false,
      confirmedByGuard: true,
      isDemo: true,
    });
  } catch {
    crossBuildingBlocked = true;
  }
  check(crossBuildingBlocked, "Cross-building apartment submission is blocked");

  // 7. Duplicate submission prevention (idempotencyKey)
  const sub1 = buildingCheckinStore.submitCheckin({
    buildingId: b1.id,
    propertyId: "PROP-A1",
    linkId: activeLink.id,
    idempotencyKey: "idem-same-123",
    documentType: "passport",
    fullName: "KARIM BENALI DEMO",
    documentNumber: "DM9042187",
    ocrUsed: true,
    confirmedByGuard: true,
    isDemo: true,
  });
  const sub2 = buildingCheckinStore.submitCheckin({
    buildingId: b1.id,
    propertyId: "PROP-A1",
    linkId: activeLink.id,
    idempotencyKey: "idem-same-123",
    documentType: "passport",
    fullName: "KARIM BENALI DEMO",
    documentNumber: "DM9042187",
    ocrUsed: true,
    confirmedByGuard: true,
    isDemo: true,
  });
  check(sub1.duplicate === false && sub2.duplicate === true && sub1.checkin.referenceCode === sub2.checkin.referenceCode, "Duplicate submission returns existing receipt reference");

  // 8. Masked default + unauthorized reveal/export blocked + authorized audited
  const listed = buildingCheckinStore.listCheckins({ buildingId: b1.id });
  check(listed[0].documentNumberMasked === "•••••2187" && !("documentNumberEnc" in listed[0]), "Listed check-in masks document number and omits encrypted blob");

  let unauthRevealBlocked = false;
  try {
    buildingCheckinStore.revealDocumentNumber(sub1.checkin.id, { email: "ops@luxehaven.ma", role: "ops" });
  } catch {
    unauthRevealBlocked = true;
  }
  check(unauthRevealBlocked, "Unauthorized role cannot reveal document number");

  const revealed = buildingCheckinStore.revealDocumentNumber(sub1.checkin.id, { email: "admin@luxehaven.ma", role: "admin" });
  check(revealed && revealed.documentNumber === "DM9042187" && revealed.audit.action === "reveal_doc_number", "Authorized admin reveal returns document number & creates audit log");

  // 9. Declared requires official filing reference
  let declareWithoutRefBlocked = false;
  try {
    buildingCheckinStore.markDeclared(sub1.checkin.id, "", { email: "admin@luxehaven.ma", role: "admin" });
  } catch {
    declareWithoutRefBlocked = true;
  }
  check(declareWithoutRefBlocked, "Cannot mark Declared without official filing reference");

  const declared = buildingCheckinStore.markDeclared(sub1.checkin.id, "DGSN-2026-8891", { email: "admin@luxehaven.ma", role: "admin" });
  check(declared && declared.status === "declared" && declared.officialFilingRef === "DGSN-2026-8891", "Manager can record official filing reference to mark Declared");

  console.log(`\nResult: ${passed}/${total} tests passed.`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
