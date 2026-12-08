import { LuPlus as Plus } from "react-icons/lu";

export default function GmeaPortfolioHero({
  canEdit,
  onCreate,
}: {
  canEdit: boolean;
  onCreate?: () => void;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 pb-1">

      <div className="w-full">
        <div className="flex items-start justify-between gap-6">
          <div>
            <h1 className="text-2xl font-semibold">
              Project portfolio
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Your projects. Every contract, every cost.
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring"
              onClick={onCreate}
            >
              <Plus size={18} aria-hidden="true" />
              <span className="hidden sm:inline">New project</span>
              <span className="sm:hidden">New</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
}
