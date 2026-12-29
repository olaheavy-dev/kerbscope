import { cardFileName, type ReportCard } from "@/lib/reportCard/card";
import { drawCard } from "@/lib/reportCard/draw";
import { makePdf } from "@/lib/reportCard/pdf";

function toBlob(canvas: HTMLCanvasElement, type: string): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("The browser made no picture."))),
      type,
      0.92,
    ),
  );
}

/** A picture is the short card, for a message. A PDF is the whole report. Makes the file on this device and gives it to the browser to download. */
export async function saveCard(card: ReportCard, type: "png" | "pdf", showPlate: boolean) {
  const { canvas, size } = await drawCard(card, type === "png" ? "short" : "whole", showPlate);
  let file: Blob;
  if (type === "png") {
    file = await toBlob(canvas, "image/png");
  } else {
    const jpeg = new Uint8Array(await (await toBlob(canvas, "image/jpeg")).arrayBuffer());
    const pdf = makePdf({ ...size, jpeg }, `Kerbscope car report card: ${card.name}`);
    file = new Blob([pdf], { type: "application/pdf" });
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = cardFileName(card, type);
  document.body.append(link);
  link.click();
  link.remove();
  // Safari reads the file after the click, so it must stay for a while.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
