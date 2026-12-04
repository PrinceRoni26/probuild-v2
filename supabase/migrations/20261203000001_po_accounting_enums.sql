-- Enum changes for D-044 / D-045 / D-046. Separate file: a new enum value cannot be
-- used in the same transaction that adds it.
--
-- Order statuses (D-044, D-046):
--   ready_to_pay -> approved   price is OK; the purchaser uploads the PO or pays
--   paid         -> issued     a PO is uploaded or a payment exists; deliveries and
--                              payments run side by side
--   received     -> settled    everything delivered (or closed short) and fully paid
-- Payment and delivery progress are computed from purchase_payments and
-- purchase_deliveries, not stored as a status.

alter type public.app_role add value if not exists 'accounting';

alter type public.purchase_order_status rename value 'ready_to_pay' to 'approved';
alter type public.purchase_order_status rename value 'paid' to 'issued';
alter type public.purchase_order_status rename value 'received' to 'settled';
