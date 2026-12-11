import type { Metadata } from "next";

export const metadata: Metadata = { title: "ProPlan demo" };

/**
 * Public demo of plan takeoff (highlight and measure on plans, D-152). No sign-in:
 * registered in OPEN_PATHS. The tool is a static page in public/demo/takeoff that runs
 * entirely in the visitor's browser: no Supabase reads, writes or storage.
 */
export default function TakeoffDemoPage() {
  return (
    <iframe
      src="/demo/takeoff/index.html"
      title="ProPlan demo"
      className="fixed inset-0 h-dvh w-full border-0"
    />
  );
}
