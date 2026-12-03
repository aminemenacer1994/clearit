# ClearIt privacy disclosure

This describes the app as built. It is not a hosted privacy-policy URL, and it is not legal advice. Store submission still needs a public URL and a named controller.

## What stays on the device

Photos, PDFs, pasted text, extracted text, cards, facts, cases, outcomes, and tool drafts are stored on the device. The personal database is SQLCipher only after a native build passes the cipher check. Until that check passes, the app refuses non-synthetic records and says the database file is not encrypted.

The database key is created on device and kept in the platform secure store. Analytics are a separate database of four event names and timestamps: library opened, search performed, export completed, deletion completed. Document text, facts, and keys are not written there.

Images chosen for reading are re-encoded on device, which drops camera metadata from the file the app keeps for recognition. Temporary capture files live in the app cache and are deleted with local records.

## What can leave the device

Export shares a JSON copy of local records and saved tool drafts through the system share sheet, only after you tap Export.

Verify is off. The app does not attach an API token, and it does not send document text. A public claim is prepared on device and is not transmitted while the verification gate is closed.

The explanation API is a separate server. Live processing of private documents is off unless `CLEARIT_LIVE_PROCESSING_ENABLED` and every safeguard check are turned on. The model driver defaults to local extraction, which does not call an external model. An HTTP model is refused unless server configuration says training is disallowed, retention is none, and that handling has been verified. When retention is none, the HTTP request also sets `store` to false. That flag is not proof that a provider honours it.

There is no sign-in screen. Server accounts can be created only by calling the API directly. The app cannot delete a server account.

## Deletion

Delete local records asks for confirmation, then removes database rows, secure-store tool drafts, and temporary capture files. It does not remove the database key, the analytics counts, or a server account.

Server explanation payloads are pruned after the configured retention window, which defaults to 15 minutes and must be 60 minutes or less to pass the safeguard check.

## Not collected by this app

The app does not include a third-party analytics SDK, advertising SDK, or crash reporter. It does not request microphone access.
