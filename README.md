# ViewCascade

ViewCascade is an independently built Chrome Manifest V3 extension for comparing a page across responsive widths. It opens with ten live previews in one 5-by-2 overview, uses local-only capture tools, and includes a CSS breakpoint map.

## Screenshots

### 5-by-2 Responsive Overview
![ViewCascade 5-by-2 responsive overview](docs/screenshots/viewcascade-overview.png)

### Manage Sizes & CSS Breakpoint Map
![ViewCascade manage sizes and CSS breakpoint map](docs/screenshots/viewcascade-manage-sizes.png)

## Install locally

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Choose **Load unpacked**.
4. Select this project directory.
5. Open an HTTP(S) page and click the ViewCascade toolbar icon.

You can also open it with `Ctrl+Shift+Y` (`MacCtrl+Shift+Y` on macOS).

## Main controls

- Start with ten approximate CSS viewports covering current phones, tablets, laptops, and desktop displays.
- Drag previews to reorder them, use the arrow buttons as a keyboard alternative, or rotate and remove a preview.
- Open **Manage sizes** to replace a removed preview with a preset, custom size, or discovered CSS breakpoint (maximum ten).
- Synchronize scrolling where same-origin access permits it.
- Capture the visible board or an individual visible preview.
- Record the active tab after pressing Record. Standard WebM remains the safest default; optional WebCodecs WebM and MP4 outputs use the two bundled MIT-licensed muxers entirely on the device.
- Use optional Compatibility mode only if a page refuses to load inside its own preview frame.
- Add previews directly from discovered CSS width breakpoints.

## Development checks

```text
node --test
node --check src/core.js
node --check src/background.js
node --check src/content.js
node --check src/offscreen.js
```

See `docs/SPEC.md`, `PRIVACY.md`, `ACCESSIBILITY.md`, `THIRD_PARTY_NOTICES.md`, and `docs/STORE_SUBMISSION_AR.md` for boundaries and release guidance.
