"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import "../preparation.css";
import { DailyStateForm } from "@/components/daily-state/DailyStateForm";

export default function DailyStatePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-papier flex items-center justify-center">
          <div className="text-encre-3">Chargement…</div>
        </div>
      }
    >
      <DailyStatePageContent />
    </Suspense>
  );
}

function DailyStatePageContent() {
  const searchParams = useSearchParams();
  const date =
    searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const preselectedGymId = searchParams.get("gymId") || undefined;

  return (
    <DailyStateForm initialDate={date} preselectedGymId={preselectedGymId} />
  );
}
