/** One frame at 60fps, used as the swipe budget. */
export const FRAME_BUDGET_MS = 16.7;

/** A gap this long counts as a dropped frame during a drag. */
export const JANK_GAP_MS = 25;

export type FrameProfile = {
  count: number;
  overBudget: number;
  maxGapMs: number;
};

export function emptyFrameProfile(): FrameProfile {
  return { count: 0, overBudget: 0, maxGapMs: 0 };
}

export function recordFrameGap(profile: FrameProfile, gapMs: number): FrameProfile {
  'worklet';
  if (!Number.isFinite(gapMs) || gapMs <= 0) {
    return profile;
  }
  // The first gaps after an idle period are the time since the previous callback, not drag jank.
  if (gapMs > 64 && profile.count < 2) {
    return profile;
  }
  return {
    count: profile.count + 1,
    overBudget: profile.overBudget + (gapMs > JANK_GAP_MS ? 1 : 0),
    maxGapMs: Math.max(profile.maxGapMs, gapMs),
  };
}

export function isFrameProfileJanky(profile: FrameProfile): boolean {
  if (profile.count < 8) {
    return false;
  }
  return profile.overBudget / profile.count > 0.25 || profile.maxGapMs > 50;
}
