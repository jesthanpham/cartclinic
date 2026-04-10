import { DashboardShell } from "@/components/store-score/dashboard-shell";
import { normalizeStoreUrl } from "@/lib/audit/url";

type PageProps = {
  searchParams?: Promise<{ store?: string }>;
};

export default async function DashboardPage({ searchParams }: PageProps) {
  const params = searchParams ? await searchParams : {};
  let initialStoreUrl = "";
  try {
    if (params.store) {
      initialStoreUrl = normalizeStoreUrl(params.store);
    }
  } catch {
    initialStoreUrl = "";
  }

  return <DashboardShell initialStoreUrl={initialStoreUrl} />;
}
