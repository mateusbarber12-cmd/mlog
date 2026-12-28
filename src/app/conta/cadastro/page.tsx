import { ProfessionalArea } from "@/components/professional-area";
import { requireMember } from "../access";

export default async function Page() {
  const { professionalId } = await requireMember("professional");
  return <><ProfessionalArea id={professionalId!} /></>;
}
