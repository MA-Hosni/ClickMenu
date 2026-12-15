import TablesPage from "../../../components/admin/tables/TablesPage";

export default async function TablesRoute({ searchParams }: { searchParams: Promise<{ manage?: string }> }) {
  return <TablesPage manage={(await searchParams).manage === "1"} />;
}
