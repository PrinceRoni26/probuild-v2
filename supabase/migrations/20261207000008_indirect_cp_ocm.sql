-- D-061: the two indirect cost lines are CP (contractor's profit) and OCM (overhead,
-- contingencies and miscellaneous), 10% each, as in the VACK quotation's DE tab.
-- The DE tab's third line (2% VAT) is multiplied by 0 there; VAT follows the project setting.

alter table public.estimates alter column indirect1_label set default 'CP';
alter table public.estimates alter column indirect2_label set default 'OCM';

update public.estimates set indirect1_label = 'CP' where indirect1_label = 'Indirect cost 1';
update public.estimates set indirect2_label = 'OCM' where indirect2_label = 'Indirect cost 2';
