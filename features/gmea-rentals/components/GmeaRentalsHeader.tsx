import { Plus } from "lucide-react-gmea";
import {
  rentalPrimaryButtonClass,
  rentalSecondaryButtonClass,
} from "@/features/gmea-rentals/utils/rentalUi";
import { rentalSections, type RentalSection } from "@/features/gmea-rentals/utils/rentalSections";

const secondaryClass =
  rentalSecondaryButtonClass +
  " border-white/40 bg-transparent text-white hover:bg-white/10";
const primaryClass =
  rentalPrimaryButtonClass +
  " border border-white/70 bg-white text-brand-700 hover:bg-teal-50";

export default function GmeaRentalsHeader({
  section,
  canEdit,
  onAddEquipment,
  onAddIncome,
  onAddExpense,
}: {
  section: RentalSection;
  canEdit: boolean;
  onAddEquipment: () => void;
  onAddIncome: () => void;
  onAddExpense: () => void;
}) {
  const { title, description } = rentalSections[section];
  const showRentalEntries = section === "bookings" || section === "income";

  return (
    <header className="rounded-[22px] bg-brand-800 px-6 py-7 text-white shadow-[0_18px_45px_-32px_rgba(3,62,60,.7)] sm:px-8 lg:px-9">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-white/75">
            GMEA / Rentals
          </p>
          <h1 className="mt-2.5 text-[34px] font-bold leading-none tracking-[-0.045em] sm:text-[42px]">
            {title}
          </h1>
          <p className="mt-3 text-sm text-white/80 sm:text-[15px]">{description}</p>
        </div>
        {canEdit && (section === "equipment" || showRentalEntries) && (
          <div className="flex flex-wrap gap-2">
            {section === "equipment" && (
              <button type="button" onClick={onAddEquipment} className={primaryClass}>
                <Plus size={17} aria-hidden="true" />
                Add equipment
              </button>
            )}
            {showRentalEntries && (
              <>
                <button type="button" onClick={onAddExpense} className={secondaryClass}>
                  <Plus size={17} aria-hidden="true" />
                  Rental expense
                </button>
                <button type="button" onClick={onAddIncome} className={primaryClass}>
                  <Plus size={18} aria-hidden="true" />
                  Rental income
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
