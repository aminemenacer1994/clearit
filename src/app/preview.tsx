import { Redirect } from 'expo-router';

import { PreviewScreen } from '@/features/preview/PreviewScreen';

export default function PreviewRoute() {
  if (!__DEV__) {
    return <Redirect href="/" />;
  }

  return <PreviewScreen />;
}
