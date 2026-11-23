-- Lump-sum subcontractor quote lines (D-020). Separate file: a new enum value
-- cannot be used in the same transaction that adds it.
alter type public.cost_category add value if not exists 'subcontract';
