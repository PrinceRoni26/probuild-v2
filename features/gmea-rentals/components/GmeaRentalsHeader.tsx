import { Plus } from "lucide-react-gmea";
import {
  rentalPrimaryButtonClass,
  rentalSecondaryButtonClass,
} from "@/features/gmea-rentals/utils/rentalUi";
import { rentalSections, type RentalSection } from "@/features/gmea-rentals/utils/rentalSections";

const secondaryClass = rentalSecondaryButtonClass;
const primaryClass = rentalPrimaryButtonClass;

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
    <header className="flex flex-wrap items-end justify-between gap-3 pb-1">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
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
