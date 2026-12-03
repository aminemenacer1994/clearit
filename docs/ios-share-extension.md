# iOS share extension plan

Status: not enabled. Native testing is pending.

ClearIt does not turn on `expo-sharing`'s iOS share extension. That extension opens the host app from the share sheet. Apple does not support that automatic foreground launch, and it can stop working. Android share uses the supported `ACTION_SEND` path and is separate.

## Target shape

When an iOS development build is tested, add a share extension target through a config plugin. Do not hand-edit `ios/` after Continuous Native Generation.

- App bundle identifier: `com.clearit.app`
- Extension bundle identifier: `com.clearit.app.ShareExtension`
- App Group: `group.com.clearit.app`
- Activation: one image, one PDF, or one text item. No web URLs.

## Staging

The extension copies the shared item into the App Group container:

```text
Inbox/<uuid>/payload
Inbox/<uuid>/manifest.json
```

`manifest.json` stores the original filename, declared MIME type, and byte length. It does not store account identifiers. The extension writes only inside the App Group and shows a short confirmation telling the person to open ClearIt. It does not call `openURL` and it does not bring the app forward.

## When ClearIt is opened

On a normal launch, the app reads `Inbox`, checks the MIME type, size, and file bytes with the same rules as the document picker, then deletes the staged files. Text recognition, if the native module is present, uses the iOS Vision path inside `expo-ocr-kit`. That path is implemented and has not been tested on a device in this group.

Until that build exists, iOS capture is the in-app camera, the photo picker, the document picker, and an explicit paste into the text field.
