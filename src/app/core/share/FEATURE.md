# Sharing files with other apps

## Functionality

- **Sharing photos out**: photos are sent as real image files through the phone's share menu (WhatsApp, e-mail, ...), never as links. Several can be sent at once. Cancelling the menu does nothing. Without a connection a message says so; if only some photos could be downloaded, the rest are shared and a message says how many are missing.
- **In a browser**: the browser's share menu is used where it accepts files; otherwise the photos are saved to the downloads. If the browser asks for a new tap, a "Share now" button appears; if it cannot read the photos at all, the user is offered to open the photo.
- Used today by Trips. (Files shared INTO the app are a separate mechanism, `shared-file.service.ts`.)

## Implementation

- `photo-share.service.ts` (`PhotoShareService`, root): `share({ photos: {url, id?, name?}[], text?, refresh?, onProgress? })` returns a status; `shareWithFeedback` adds the toasts (`shared.photoShare.*`); `busy` signal blocks a second run.
- `photo-share.platform.ts` (`PHOTO_SHARE_PLATFORM` token): all Capacitor / browser calls, replaced in specs.
- Native: `Filesystem.downloadFile` (no CORS) into `Cache/share-photos/`, 3 at a time, then `Share.share({ files })`. The folder is emptied at the start of the next share, not after this one, because the receiving app may still be reading. Android's `FileProvider` `cache-path` covers it. `downloadFile` is deprecated in favour of `@capacitor/file-transfer` and would be the thing to swap on a major upgrade.
- Failed downloads: `refresh()` is called once and the failed ones retried. The native download does not report the HTTP status, so any failure triggers it (presigned URLs expire after 1 h).
- File names are ASCII (`<name>-NN.<ext>`); the extension comes from the content type on web and from the URL on native.
- Web depends on the storage CORS rules allowing `GET` from the app's origin; without them the result is `blocked`.
