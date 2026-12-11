import { Figtree, Noto_Sans_Devanagari, Noto_Sans_Gurmukhi } from "next/font/google";
import { TabletCheckIn } from "@/frontend/components/tablet/TabletCheckIn";

// Figtree for Latin text, Noto for Hindi (Devanagari) and Punjabi (Gurmukhi); the browser picks per character.
const latin = Figtree({ subsets: ["latin"], variable: "--font-tablet" });
const deva = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva" });
const guru = Noto_Sans_Gurmukhi({ subsets: ["gurmukhi"], variable: "--font-guru" });

export default async function Page({ params }: PageProps<"/tablet/[id]">) {
  const { id } = await params;
  return <TabletCheckIn patientId={id} fontClass={`${latin.variable} ${deva.variable} ${guru.variable}`} />;
}
