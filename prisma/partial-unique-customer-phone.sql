-- Partial unique indexes: one ACTIVE customer profile per (phone, type, agent),
-- and one ACTIVE owner per phone (owners are global, not per-agent).
-- `prisma db push` cannot create partial indexes — run this manually on the VPS
-- AFTER `prisma db push`. The old index was (phone, type) globally; it is
-- replaced here because customer profiles are now per-advisor (Behzad's rule,
-- 9 Azar 1405: each advisor works on their own separate profile for the same
-- person). The relaxation is safe: the old index already forbade any active
-- duplicate per (phone, type), so no active row can violate the new indexes.
-- The API enforces the same rules first (POST /api/customers clash check,
-- PATCH transfer guard); these indexes are the database backstop (P2002).

DROP INDEX IF EXISTS "Customer_phone_type_active_idx";

-- Customers (BUYER/SELLER/TENANT): one active profile per agent.
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_phone_type_agent_active_idx"
  ON "Customer" (phone, type, "assignedAgentId")
  WHERE "deletedAt" IS NULL AND type <> 'OWNER';

-- Owners: one active owner per phone, across all agents.
CREATE UNIQUE INDEX IF NOT EXISTS "Customer_phone_owner_active_idx"
  ON "Customer" (phone)
  WHERE "deletedAt" IS NULL AND type = 'OWNER';
