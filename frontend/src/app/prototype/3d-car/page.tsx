import type { Metadata } from "next";
import { Car3dPrototype } from "./Car3dPrototype";

export const metadata: Metadata = {
  title: "3D car prototype",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <Car3dPrototype />;
}
