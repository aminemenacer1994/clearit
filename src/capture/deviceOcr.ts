import { requireOptionalNativeModule } from 'expo';

import { CaptureError } from '@/capture/types';

/**
 * On-device text recognition.
 * Android: ML Kit Latin script, in a development build.
 * iOS: Vision, in a development build. Device testing is still pending.
 * Expo Go does not include the native module.
 */
export async function recognizeOnDevice(uri: string): Promise<{ text: string; ran: boolean }> {
  if (!requireOptionalNativeModule('ExpoOcrKit')) {
    return { text: '', ran: false };
  }
  try {
    const kit = await import('expo-ocr-kit');
    const result = await kit.recognizeText(uri);
    return { text: result.text ?? '', ran: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('not available') || message.includes('ExpoOcrKit')) {
      return { text: '', ran: false };
    }
    throw new CaptureError('This image could not be read.', 'unreadable');
  }
}
