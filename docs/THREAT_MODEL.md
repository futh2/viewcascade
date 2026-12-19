# Threat model

## Protected assets

- Page content visible in preview frames.
- Screenshots and recordings requested by the user.
- The user's browsing context and local preferences.

## Trust boundaries

- Web pages are untrusted.
- Messages from content contexts are validated by type and sender tab.
- The service worker performs privileged capture and temporary rule updates.
- The offscreen document receives only a browser-issued capture stream ID.

## Primary mitigations

- No remote code or dynamic evaluation.
- No permanent host permission and no background browsing collection.
- HTTP(S)-only URL validation.
- Numeric dimension bounds and five-preview limit.
- Session-only, tab-scoped, exact-host, subframe-only compatibility rules.
- Page-derived values are rendered through text nodes.
- Recording requires an explicit click and stops on user command or workspace close.

## Residual risks

- Compatibility mode removes frame-oriented headers for matching subframe responses in the current tab. The UI labels it explicitly and it is off by default.
- A page can behave differently when embedded or update its own content while being captured.
- Browser/platform bugs are outside the extension's control.

