# ViewCascade 1.0 — Clean-room specification

## Purpose

ViewCascade is an independently implemented Chrome extension for comparing one web page at several responsive widths. It does not reuse proprietary source code, device frames, tutorials, or wording from Mobile View. Its two pinned recording libraries come from their official upstream MIT packages and retain their notices.

## User-visible scope

- Open a responsive preview board only after the user clicks the extension action.
- Open with ten useful responsive previews in a single 5-by-2 overview without page-level scrolling.
- Use familiar device labels only as approximate CSS viewport references; no vendor frames, logos, or affiliation claims.
- Let the user remove, rotate, drag, and keyboard-move previews while keeping a maximum of ten.
- Add, remove, rotate, resize, and zoom preview cards.
- Synchronize scrolling across reachable same-origin previews.
- Capture one preview or the whole board as a PNG.
- Record the active tab after an explicit user action and download standard WebM, WebCodecs WebM, or WebCodecs MP4.
- Select System, Light, or Dark appearance.
- Discover CSS width breakpoints that are readable from the page and create a preview from a discovered breakpoint.
- Provide original English and Arabic interface text.

## Explicit non-goals

- No copied vendor device frames, videos, source code, or store text.
- No remote code, analytics, accounts, cloud sync, advertising, or data sale.
- No unlisted or unlicensed third-party runtime package.
- No permanent access to every website.
- No claim that an iframe can bypass authentication or every site's embedding policy.
- No pixel-identical recreation of another extension.

## Security and privacy boundaries

- Page access is temporary and begins only after the user clicks the extension.
- Only HTTP(S) tabs are accepted.
- Header changes, where needed for previewing, are session-only, tab-scoped, subframe-only, and limited to the active origin.
- All dimensions, zoom values, messages, URLs, and captured rectangles are validated.
- Page-derived text is inserted with `textContent`; dynamic code evaluation is forbidden.
- Screenshots and recordings are processed locally and downloaded locally.
- The extension makes no network requests of its own.

## Compatibility

- Chrome 116 or newer.
- Manifest V3.

## Acceptance criteria

1. `node --test` passes for validation, presets, rotation, breakpoint parsing, MIME selection, recording-format validation, and third-party integrity.
2. Every JavaScript file passes `node --check` and every JSON file parses.
3. Static audit finds no old extension ID, old product domains, remote scripts, `eval`, or broad host permissions.
4. The unpacked extension loads and its service worker starts without an error.
5. The preview board opens on a local test page, keyboard focus remains visible, Escape closes dialogs/board, and the three theme buttons expose `aria-pressed`.
6. The release ZIP contains `manifest.json` at its root and only clean project files.

## Known platform limits

- Cross-origin iframe documents cannot be scripted by the page overlay; sync and breakpoint inspection may be partial.
- Some websites deliberately prevent embedding in ways that cannot be safely or reliably overridden.
- Standard WebM depends on MediaRecorder support and remains the default. WebCodecs WebM/MP4 also depend on local video/audio encoder support and fail visibly instead of silently dropping audio.
- `webm-muxer` and `mp4-muxer` are pinned, MIT-licensed, deprecated upstream dependencies; see `THIRD_PARTY_NOTICES.md`.
