import { PageHeader, EmptyState } from "@/components/app/PageHeader";

export function ComingLater({ title, module }: { title: string; module: string }) {
  return (
    <>
      <PageHeader title={title} />
      <EmptyState title={`${module} is coming in a later phase.`}>
        This first build covers the construction project lifecycle. See docs/spec/later.md.
      </EmptyState>
    </>
  );
}
