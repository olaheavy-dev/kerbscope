import type { Metadata } from "next";
import { Suspense } from "react";
import { VehicleCaseFileClient } from "@/components/VehicleCaseFileClient";

interface CaseFilePageProps {
  params: Promise<{ reg: string }>;
}

export const metadata: Metadata = {
  title: "Car check | Kerbscope",
  description:
    "One clear answer about a used car, from its DVLA and MOT records, with the faults shown on the car.",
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
          Loading car check...
        </div>
      }
    >
      <CaseFileContent params={params} />
    </Suspense>
  );
}
