-- alone in its file: a value of an enum cannot be used in the transaction that adds it.

-- laffa sent a partner their balance.
alter type public.wallet_entry_type add value 'payout';
-- a store pays back what laffa gave a customer or a driver for its mistake.
alter type public.wallet_entry_type add value 'store_refund';
