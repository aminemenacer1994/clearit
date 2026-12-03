import { redirectSharedPath } from '@/capture/nativeIntent';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  return redirectSharedPath(path);
}
