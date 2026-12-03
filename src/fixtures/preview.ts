/** Synthetic copy for the development component preview. Nothing here is a user record. */

export const previewList = [
  {
    id: 'agreement',
    title: 'Rental agreement',
    subtitle: 'Saved for a closer read',
    tone: 'sage',
  },
  {
    id: 'letter',
    title: 'Insurance letter',
    subtitle: 'Sample evidence attached',
    tone: 'frosted',
  },
  {
    id: 'bill',
    title: 'Energy bill',
    subtitle: 'Needs another look',
    tone: 'warning',
  },
] as const;

export type PreviewTone = (typeof previewList)[number]['tone'];

export const previewEmpty = {
  title: 'Nothing saved yet',
  message: 'Items you keep will show up here. This is sample copy only.',
} as const;

export const previewError = {
  title: 'This sample could not load',
  message: 'Nothing was sent anywhere. This message is a local fixture.',
} as const;