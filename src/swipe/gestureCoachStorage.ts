import * as SecureStore from 'expo-secure-store';

const KEY = 'clearit.swipe.coach.dismissed';

export async function readSwipeCoachDismissed(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(KEY);
  return raw === '1';
}

export async function writeSwipeCoachDismissed(): Promise<void> {
  await SecureStore.setItemAsync(KEY, '1');
}
