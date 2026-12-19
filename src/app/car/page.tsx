/**
 * Internal dependencies
 */
import { prepareRequest } from "@/server/request";
import { CostTracker } from "@/components/cost-tracker";

export default async function CarPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  await prepareRequest();
  const { id } = await searchParams;
  return <CostTracker owner="vehicle" selectedId={id} />;
}
