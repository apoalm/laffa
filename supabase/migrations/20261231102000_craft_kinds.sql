-- alone in its file: a value of an enum cannot be used in the transaction that adds it.

-- a craftsman asked for more than the price that was agreed.
alter type public.complaint_kind add value 'overcharged';
-- a customer did not pay a craftsman, or was not there.
alter type public.complaint_kind add value 'not_paid';
alter type public.complaint_kind add value 'no_show';
