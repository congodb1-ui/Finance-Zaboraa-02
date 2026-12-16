-- ==============================================================================
-- Zaboraa Finance (https://finance.zaboraa.com)
-- Migration: 20261216000000_portfolio_registry.sql
-- Description:
--   Persistent, extensible Portfolio & Wealth Registry storing Consolidated
--   Income Receipts, Expected Pipeline Payments, Assets (Flats, Jewellery,
--   Vehicles, Land, Loans), Bank Accounts, Trading Accounts, Donations,
--   Upwork Stats, and Audit Tracker state per user.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.portfolio_states (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  version    text NOT NULL DEFAULT 'V3.5',
  state      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.portfolio_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "portfolio_states: owner all" ON public.portfolio_states;
CREATE POLICY "portfolio_states: owner all"
  ON public.portfolio_states
  FOR ALL
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.portfolio_states TO authenticated, service_role;

DROP TRIGGER IF EXISTS handle_updated_at ON public.portfolio_states;
CREATE TRIGGER handle_updated_at
  BEFORE UPDATE ON public.portfolio_states
  FOR EACH ROW EXECUTE FUNCTION moddatetime(updated_at);
