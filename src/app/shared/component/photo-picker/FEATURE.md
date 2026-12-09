# Photo picker (photo gallery field)

## Functionality

A photo grid used for car photos and for the blog (Jurnal) cover and gallery. You can add up to 20 photos; a counter shows how many slots are used.

- Adding photos always offers two options: take a picture with the phone camera, or choose from the gallery (several photos at once). On a computer, where there is no camera to launch, a single "choose file" action is shown instead. The add control is a full-width camera + gallery button above the thumbnails (no drag & drop).
- Each picked photo shows a placeholder while it is prepared, then turns into a thumbnail.
- Tap a photo to make it the main photo; remove a photo with the small x on it. If the main photo is removed, the first remaining photo becomes the main one.
- Only JPG, PNG, GIF and WebP images up to 10 MB are accepted; anything else is skipped with a message. When the limit is reached the add action is disabled, and if a batch would exceed it only the photos that fit are added.
- In the blog editor, photos are listed one per row, each with an optional caption field.
- In the blog editor, uploaded photos have an "insert into text" button under them and, on a computer, can also be dragged into the text.

## Implementation

- Component: `shared/component/photo-picker/` (`<app-photo-picker>`). Inputs `photos`, `maxPhotos` (20), `dragHint`, `useLabelKey` (translation key: shows a button under each photo without a pending `file`), `isUsed` / `usedLabelKey` (label for photos already used by the host), `captionLabelKey` / `captionPlaceholderKey` (translation keys: row layout with a caption field per photo, kept in `PhotoPickerItem.caption`); outputs `photosChange`, `removed`, `use`. The parent owns persistence.
- The add control is a full-width `<app-image-source-picker variant="split" [fullWidth]="true" [multiple]="true">` above the thumbnail grid (see `shared/component/image-source-picker/FEATURE.md`); it is rendered only while slots remain and is `[disabled]` otherwise. Its `(filesSelected)` (camera and gallery sources) feeds `_addFiles()`; the component has no drag & drop handlers of its own for intake (only the thumbnail drag-out for the blog editor). The component no longer owns a hidden `<input type="file">`.
- `_addFiles()`: limit check, type/size validation, then a one-at-a-time queue (`_drain`) that resizes (`resizeImage`, 1920px) and reads a data URL before emitting `photosChange`.
- The old "waiting for the OS picker" tile (`awaitingPicker`, tap/cancel handling) was removed because the shared picker does not expose open/cancel events; only per-file placeholder tiles remain. The translation key `shared.photoPicker.preparing` is now unused.

With captions on, Enter in a caption field blurs it and emits `(captionSubmit)` with the photo.
