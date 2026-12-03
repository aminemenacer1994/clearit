/** Distance in points before a swipe commits. */
export const SWIPE_DISTANCE = 96;

/** Velocity in points per second to commit early. */
export const SWIPE_VELOCITY = 900;

/** Minimum movement before choosing an axis lock. */
export const AXIS_LOCK_THRESHOLD = 14;

/**
 * The dominant axis must be at least this many times the other axis.
 * Near-equal movement is a diagonal and is rejected.
 */
export const DIAGONAL_DOMINANCE = 1.4;

/** Maximum card rotation in degrees while dragging. */
export const MAX_CARD_ROTATION = 6;

/** Pan must exceed this before it wins over tap. */
export const PAN_MIN_DISTANCE = 12;

export const TAP_MAX_DISTANCE = 10;

/** Screen-edge band left for Android back and iOS edge-swipe. */
export const SYSTEM_GESTURE_EDGE = 32;

/** Responsive return after a rejected drag. */
export const SNAP_SPRING = {
  damping: 24,
  stiffness: 420,
  mass: 0.7,
  overshootClamping: true,
} as const;

/** Settle back onto the deck after a swipe that does not advance. */
export const RETURN_SPRING = {
  damping: 20,
  stiffness: 280,
  mass: 0.8,
  overshootClamping: false,
} as const;

/** Carry a completed right swipe off the deck. */
export const ADVANCE_SPRING = {
  damping: 28,
  stiffness: 170,
  mass: 0.85,
  overshootClamping: true,
} as const;

export type AxisDecision = 'none' | 'horizontal' | 'vertical' | 'reject';

export function isSystemGestureEdge(absoluteX: number, windowWidth: number): boolean {
  'worklet';
  return absoluteX <= SYSTEM_GESTURE_EDGE || absoluteX >= windowWidth - SYSTEM_GESTURE_EDGE;
}

export function decideAxis(dx: number, dy: number): AxisDecision {
  'worklet';
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax < AXIS_LOCK_THRESHOLD && ay < AXIS_LOCK_THRESHOLD) {
    return 'none';
  }
  const major = Math.max(ax, ay);
  const minor = Math.min(ax, ay);
  if (minor >= AXIS_LOCK_THRESHOLD * 0.75 && major < minor * DIAGONAL_DOMINANCE) {
    return 'reject';
  }
  return ax >= ay ? 'horizontal' : 'vertical';
}

/** Finger-following with light resistance past the commit distance. */
export function resistedDistance(distance: number): number {
  'worklet';
  const cap = SWIPE_DISTANCE * 1.85;
  const magnitude = Math.abs(distance);
  if (magnitude <= cap) {
    return distance;
  }
  return Math.sign(distance) * (cap + (magnitude - cap) * 0.3);
}

/**
 * Vertical drags scroll when the excerpt can still move that way.
 * At the top, a downward drag is a swipe. At the bottom, an upward drag is a swipe.
 */
export function scrollCanConsume(dy: number, offset: number, maxOffset: number): boolean {
  'worklet';
  if (maxOffset <= 1) {
    return false;
  }
  if (dy < 0) {
    return offset < maxOffset - 1;
  }
  if (dy > 0) {
    return offset > 1;
  }
  return false;
}

export function directionForOffsets(
  dx: number,
  dy: number,
  axis: 'horizontal' | 'vertical',
): 'left' | 'right' | 'up' | 'down' | null {
  'worklet';
  if (axis === 'horizontal') {
    if (Math.abs(dx) < SWIPE_DISTANCE) {
      return null;
    }
    return dx < 0 ? 'left' : 'right';
  }
  if (Math.abs(dy) < SWIPE_DISTANCE) {
    return null;
  }
  return dy < 0 ? 'up' : 'down';
}

export function directionForRelease(
  dx: number,
  dy: number,
  vx: number,
  vy: number,
  axis: 'horizontal' | 'vertical',
): 'left' | 'right' | 'up' | 'down' {
  'worklet';
  if (axis === 'horizontal') {
    const useVelocity = Math.abs(dx) < SWIPE_DISTANCE && Math.abs(vx) >= SWIPE_VELOCITY;
    return (useVelocity ? vx : dx) < 0 ? 'left' : 'right';
  }
  const useVelocity = Math.abs(dy) < SWIPE_DISTANCE && Math.abs(vy) >= SWIPE_VELOCITY;
  return (useVelocity ? vy : dy) < 0 ? 'up' : 'down';
}

export function meetsSwipeThreshold(dx: number, dy: number, vx: number, vy: number, axis: 'horizontal' | 'vertical') {
  'worklet';
  if (axis === 'horizontal') {
    return Math.abs(dx) >= SWIPE_DISTANCE || Math.abs(vx) >= SWIPE_VELOCITY;
  }
  return Math.abs(dy) >= SWIPE_DISTANCE || Math.abs(vy) >= SWIPE_VELOCITY;
}