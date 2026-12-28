-- alone in its file: a value of an enum cannot be used in the transaction that adds it.

-- the customer did not answer a quote in time.
alter type public.prescription_status add value 'expired';
