# Photo viewer (lightbox)

## Functionality

A full-screen photo viewer used wherever a photo is tapped: black background, swipe (or arrows / keyboard on desktop) between photos, pinch or double-tap to zoom, a single tap hides or shows the buttons, a counter, thumbnails and an optional caption. Closed with the X or the back button. Where the screen allows it (trip photos), a share button at the top right sends the current photo to another app.

## Implementation

- Open it only through `PhotoViewerService.open(urls, startIndex, altText, captions, share?)`; it attaches `PhotoLightboxComponent` to `<body>`.
- `share: { photos, refresh? }` (same order as `urls`) is the opt-in for the share button; the work is done by `core/share/PhotoShareService`.
