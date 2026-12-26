import type { Metadata } from "next";
import { Suspense } from "react";
import { CaseFileFrame, CaseFileLoading } from "@/components/CaseFileFrame";
import { ReportCardPage } from "@/components/ReportCardPage";

interface CardPageProps {
  params: Promise<{ reg: string }>;
}

export const metadata: Metadata = {
  title: "Car report card | Kerbscope",
  description: "One card with everything we found about a used car, to save as a picture or a PDF.",
};

async function CardContent({ params }: CardPageProps) {
  const { reg } = await params;
  const decoded = decodeURIComponent(reg);
  return <ReportCardPage key={decoded} registration={decoded} />;
}

export default function CardPage({ params }: CardPageProps) {
  return (
    <Suspense
      fallback={
        <CaseFileFrame>
          <CaseFileLoading />
        </CaseFileFrame>
      }
    >
      <CardContent params={params} />
    </Suspense>
  );
}
