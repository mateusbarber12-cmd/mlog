import { RegistrationList, type ListQuery } from "../registration-list";

export default function Page({ searchParams }: { searchParams: ListQuery }) {
  return <RegistrationList table="professionals" searchParams={searchParams} />;
}
