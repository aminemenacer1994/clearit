/** Route an Android share deep link to capture. Other paths stay unchanged. */
export function redirectSharedPath(path: string): string {
  try {
    const url = new URL(path, 'clearit://local');
    if (url.hostname === 'expo-sharing') {
      return '/capture?intake=share';
    }
  } catch {
    return path;
  }
  return path;
}
