-- Apply with: wrangler d1 execute coffe-operations-v1 --remote --file=migrations/0006_worker_shift.sql
-- A Worker's assigned Shift is an attribute of the credential, never of the request body.
ALTER TABLE credentials ADD COLUMN shift TEXT CHECK (shift IN ('morning', 'afternoon'));

UPDATE credentials SET shift = 'morning' WHERE role = 'worker' AND username = 'worker_morning';
UPDATE credentials SET shift = 'afternoon' WHERE role = 'worker' AND username = 'worker_afternoon';
