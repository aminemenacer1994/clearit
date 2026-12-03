import * as Haptics from 'expo-haptics';
import { AccessibilityInfo, Platform } from 'react-native';

import type { SwipeDirection } from '@/swipe/types';

let reduceMotionCached: boolean | null = null;

export async function refreshReduceMotion(): Promise<boolean> {
  const enabled = await AccessibilityInfo.isReduceMotionEnabled();
  reduceMotionCached = enabled;
  return enabled;
}

export function setReduceMotion(enabled: boolean): void {
  reduceMotionCached = enabled;
}

export function prefersReducedMotion(): boolean {
  return reduceMotionCached === true;
}

function shouldUseHaptics(): boolean {
  if (prefersReducedMotion()) {
    return false;
  }
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

export async function hapticForIntent(intent: string): Promise<void> {
  if (!shouldUseHaptics()) {
    return;
  }
  try {
    switch (intent) {
      case 'simplify':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'understood':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'bookmark':
        await Haptics.selectionAsync();
        break;
      case 'evidence':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'details':
        await Haptics.selectionAsync();
        break;
      case 'undo':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        break;
      case 'snapBack':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      default:
        break;
    }
  } catch {
    // Haptics are best-effort in Expo Go.
  }
}

/** One light cue when a drag crosses the commit line. Distinct per direction. */
export async function hapticForDirection(direction: SwipeDirection): Promise<void> {
  if (!shouldUseHaptics()) {
    return;
  }
  try {
    switch (direction) {
      case 'left':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'right':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'up':
        await Haptics.selectionAsync();
        break;
      case 'down':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
        break;
      default:
        break;
    }
  } catch {
    // Haptics are best-effort in Expo Go.
  }
}