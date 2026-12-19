/**
 * External dependencies
 */
import { timingSafeEqual } from "node:crypto";

/**
 * Internal dependencies
 */
import { isJob, runJob } from "@/server/jobs";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return false;
  }
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request, { params }: { params: Promise<{ job: string }> }) {
  if (!authorized(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { job } = await params;
  if (!isJob(job)) {
    return Response.json({ error: "Unknown job" }, { status: 404 });
  }
  try {
    const message = await runJob(job);
    console.log(`[cron] ${job}: ${message}`);
    return Response.json({ ok: true, job, message });
  } catch (e) {
    console.error(`[cron] ${job} failed`, e);
    return Response.json({ ok: false, job }, { status: 500 });
  }
}
