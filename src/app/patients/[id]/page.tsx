import { PatientDetail } from "@/frontend/components/detail/PatientDetail";

export default async function Page({ params }: PageProps<"/patients/[id]">) {
  const { id } = await params;
  return <PatientDetail patientId={id} />;
}
