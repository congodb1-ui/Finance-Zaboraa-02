import { createClient } from '../supabase/client';
import { buildV35PortfolioState } from '../portfolio/v35-seed';
import type { PortfolioState } from '../../types/portfolio';

function isMissingTableError(err: any): boolean {
  if (!err) return false;
  const code = String(err.code || '').trim();
  const msg = String(err.message || err.details || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('portfolio_states') && msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function sanitizeLoadedPortfolioState(state: PortfolioState): PortfolioState {
  const cleanedTracker = (state.trackerItems || []).filter(
    (item) =>
      item.id !== 'OPEN-2' &&
      item.code !== 'LAND' &&
      !String(item.id || '').startsWith('CLS-') &&
      item.status !== 'closed'
  );
  return {
    ...state,
    trackerItems: cleanedTracker,
    upwork: state.upwork
      ? {
          ...state.upwork,
          flags: [],
        }
      : state.upwork,
  };
}

/**
 * Loads the user's persisted Portfolio & Wealth state.
 * - Primary store: `public.portfolio_states` (with RLS)
 * - Graceful fallback: `public.ai_settings.feature_toggles.portfolio_state`
 *   so production works cleanly even before applying the latest SQL migration.
 * - Automatically seeds exact V3.5 baseline if no saved state exists yet.
 */
export async function getPortfolioState(client?: any): Promise<PortfolioState> {
  const supabase = client || createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Unauthorized');
  }

  // 1. Try primary portfolio_states table
  const { data: row, error } = await supabase
    .from('portfolio_states')
    .select('state, updated_at')
    .eq('user_id', user.id)
    .maybeSingle();

  if (!error && row?.state && Array.isArray(row.state.receipts)) {
    return sanitizeLoadedPortfolioState({
      ...row.state,
      updatedAt: row.updated_at || row.state.updatedAt || new Date().toISOString(),
    } as PortfolioState);
  }

  // 2. Fallback read from ai_settings.feature_toggles.portfolio_state
  const { data: aiRow } = await supabase
    .from('ai_settings')
    .select('feature_toggles')
    .eq('user_id', user.id)
    .maybeSingle();

  const toggleState = aiRow?.feature_toggles?.portfolio_state;
  if (toggleState && Array.isArray(toggleState.receipts)) {
    return sanitizeLoadedPortfolioState(toggleState as PortfolioState);
  }

  // 3. First-time initialization: seed V3.5 baseline
  const seeded = buildV35PortfolioState();
  await savePortfolioState(seeded, supabase).catch((seedErr) => {
    console.warn('[portfolio] Initial seed persistence skipped:', seedErr?.message);
  });
  return seeded;
}

export async function savePortfolioState(
  nextState: PortfolioState,
  client?: any
): Promise<PortfolioState> {
  const supabase = client || createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Unauthorized');
  }

  const stamped: PortfolioState = {
    ...nextState,
    updatedAt: new Date().toISOString(),
  };

  // 1. Try primary portfolio_states table
  const { error } = await supabase
    .from('portfolio_states')
    .upsert(
      {
        user_id: user.id,
        version: stamped.version || 'V3.5',
        state: stamped,
        updated_at: stamped.updatedAt,
      },
      { onConflict: 'user_id' }
    );

  if (!error) {
    return stamped;
  }

  if (!isMissingTableError(error)) {
    throw new Error(`Failed to save portfolio state: ${error.message}`);
  }

  // 2. Fallback to ai_settings.feature_toggles.portfolio_state if SQL migration hasn't run yet
  const { data: existingAi } = await supabase
    .from('ai_settings')
    .select('id, feature_toggles')
    .eq('user_id', user.id)
    .maybeSingle();

  const mergedToggles = {
    ...(existingAi?.feature_toggles || {}),
    portfolio_state: stamped,
  };

  if (existingAi?.id) {
    const { error: updErr } = await supabase
      .from('ai_settings')
      .update({
        feature_toggles: mergedToggles,
        updated_at: stamped.updatedAt,
      })
      .eq('user_id', user.id);

    if (updErr) {
      throw new Error(`Failed to save portfolio fallback state: ${updErr.message}`);
    }
  } else {
    const { error: insErr } = await supabase.from('ai_settings').insert({
      user_id: user.id,
      ai_enabled: true,
      feature_toggles: mergedToggles,
      updated_at: stamped.updatedAt,
    });
    if (insErr) {
      throw new Error(`Failed to initialize portfolio fallback state: ${insErr.message}`);
    }
  }

  return stamped;
}

export async function resetPortfolioToV35Baseline(client?: any): Promise<PortfolioState> {
  const baseline = buildV35PortfolioState();
  return savePortfolioState(baseline, client);
}
