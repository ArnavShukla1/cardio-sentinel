import { UnitBoard } from "@/frontend/components/board/UnitBoard";
import { RiskQueue } from "@/frontend/components/queue/RiskQueue";

export default function Home() {
  return (
    <main className="flex flex-1">
      <UnitBoard />
      <RiskQueue />
    </main>
  );
}
