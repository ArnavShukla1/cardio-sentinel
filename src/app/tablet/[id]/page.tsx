import { TabletCheckIn } from "@/frontend/components/tablet/TabletCheckIn";

export default async function Page({ params }: PageProps<"/tablet/[id]">) {
  const { id } = await params;
  return <TabletCheckIn patientId={id} />;
}
