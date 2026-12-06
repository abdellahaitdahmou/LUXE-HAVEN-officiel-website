import React from "react";
import { GuardCheckinClient } from "@/components/security/GuardCheckinClient";

export const dynamic = "force-dynamic";

export default function SecurityCheckinTokenPage({
  params,
}: {
  params: { token: string };
}) {
  return <GuardCheckinClient initialToken={params.token} />;
}
