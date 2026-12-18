/**
 * Internal dependencies
 */
import { CostTracker } from "@/components/cost-tracker";

export default async function CarPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <CostTracker owner="vehicle" selectedId={id} />;
}
