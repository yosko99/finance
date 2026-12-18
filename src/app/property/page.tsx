/**
 * Internal dependencies
 */
import { CostTracker } from "@/components/cost-tracker";

export default async function PropertyPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <CostTracker owner="property" selectedId={id} />;
}
