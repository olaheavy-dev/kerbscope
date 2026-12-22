import type { Metadata } from "next";
import { Suspense } from "react";
import { VehicleCaseFileClient } from "@/components/VehicleCaseFileClient";

interface CaseFilePageProps {
  params: Promise<{ reg: string }>;
}

export const metadata: Metadata = {
  title: "Vehicle Case File | Kerbside",
  description:
    "Official UK DVLA VES, DVSA MOT history, JEV odometer verification, and 6-archetype 3D inspection case file.",
};

async function CaseFileContent({ params }: CaseFilePageProps) {
  const { reg } = await params;
  const decoded = decodeURIComponent(reg);
  return <VehicleCaseFileClient key={decoded} registration={decoded} />;
}

export default function VehicleCaseFilePage({ params }: CaseFilePageProps) {
  return (
    <Suspense
      fallback={
        <div className="bg-bg-primary text-text-secondary flex min-h-screen items-center justify-center p-6 text-sm">
          Loading vehicle case file...
        </div>
      }
    >
      <CaseFileContent params={params} />
    </Suspense>
  );
}
