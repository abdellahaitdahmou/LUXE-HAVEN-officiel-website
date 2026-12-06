/**
 * Building Check-in Feature Flag & Demo Mode Configuration.
 * Real guest identity intake is OFF by default until CNDP authorization
 * and official reporting procedures are completed.
 */

export function isBuildingCheckinLiveMode(): boolean {
  return process.env.BUILDING_CHECKIN_LIVE_ENABLED === "true";
}

export interface DemoCheckinSample {
  id: string;
  label: string;
  documentType: "passport" | "national_id";
  fullName: string;
  documentNumber: string;
  simulatedRawOcr: string;
}

export const DEMO_CHECKIN_SAMPLES: DemoCheckinSample[] = [
  {
    id: "demo-passport-1",
    label: "Exemple Passeport (Fictif)",
    documentType: "passport",
    fullName: "KARIM BENALI DEMO",
    documentNumber: "DM9042187",
    simulatedRawOcr: "P<MARBENALI<<KARIM<DEMO<<<<<<<<<<<<\nDM90421872MAR9004124M3010209<<<<<<04",
  },
  {
    id: "demo-cin-1",
    label: "Exemple CIN (Fictif)",
    documentType: "national_id",
    fullName: "SALMA EL FASSI DEMO",
    documentNumber: "JB492018",
    simulatedRawOcr: "ROYAUME DU MAROC\nCARTE NATIONALE D'IDENTITE\nSALMA EL FASSI DEMO\nN° JB492018",
  },
];
