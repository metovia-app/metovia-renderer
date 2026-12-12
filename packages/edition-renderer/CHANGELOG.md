# Changelog

## Unreleased

- Add optional Analytics tracking for edition covers, contents, article links and navigation.

## 1.1.0

- Support public author references, host-provided profile links and photos in edition contents.

## 1.0.0 — 2026-11-25 (private release candidate)

- Pure Edition list/detail renderer for Content API v1 JSON; optional React/SSR.
- Independent `edition.js` / `MetoviaEdition.init()` with events, update, destroy,
  target reservation and multiple independent instances.
- Metovia Default, Custom Theme, Unstyled and SDK-only Headless integration.
- Editorial TOC, safe host links/media, bounded cursor pagination and fallbacks.
- Independent bundle budget, checksums and immutable local release preparation.

No public npm or CDN publication. The host fetches with its Secret API key on the
server, maps media through its live-authorized route and supplies JSON. No browser
Content API fetch, other feature runtime or automatic refresh is included.
