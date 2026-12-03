import type { EntitlementSnapshot, FeatureKey } from '@/entitlements/types';

const developmentPro: Record<FeatureKey, boolean> = {
  reply: true,
  ask: true,
  truecost: true,
  'truecost.compare': true,
  'truecost.save': true,
  'reply.share': true,
  'ask.followup': true,
  protect: true,
  forms: true,
  decision: true,
  crosscheck: true,
  verify: false,
};

const developmentLimited: Record<FeatureKey, boolean> = {
  reply: true,
  ask: true,
  truecost: true,
  'truecost.compare': false,
  'truecost.save': true,
  'reply.share': true,
  'ask.followup': true,
  protect: true,
  forms: true,
  decision: true,
  crosscheck: true,
  verify: false,
};

/** Development-only entitlement fixture. No live billing hooks. */
export function readEntitlementFixture(tier: 'free' | 'pro' = 'pro'): EntitlementSnapshot {
  return {
    tier: tier === 'pro' ? 'development-pro' : 'development-free',
    fixture: true,
    features: tier === 'pro' ? developmentPro : developmentLimited,
    notice: 'Entitlements are development fixtures only. Billing is not connected.',
  };
}

export function isFeatureEnabled(snapshot: EntitlementSnapshot, feature: FeatureKey): boolean {
  return snapshot.features[feature] === true;
}