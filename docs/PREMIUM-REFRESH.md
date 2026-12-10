# DIA premium refresh

The standalone DIA app has a new mobile-first welcome, chat layout, composer, quick prompts, tools panel and light/dark styling. It retains the existing portrait, catalog engine, server, profiles, voice and shade features. The separately embedded website widget has not been visually redesigned.

The visual direction uses the project's existing Chocolate Luxe palette; no separate ZULI design reference was available for an exact match. The welcome no longer disappears automatically, and the composer no longer automatically opens a phone keyboard after entering the chat.

## Run

With Node 20 or later: `npm ci`, then `npm start`, then visit http://localhost:3000. For live AI, configure the server-side environment as described in the main README. Without a provider key, DIA runs in catalog-guide mode. The supplied catalog is a snapshot; price, availability, product routes, image hosting and any live cart connection still require store-side verification. No deployment has been performed.

## Checks

45 Node tests and 22 browser checks passed. The browser tests include local catalog search, optional profiles, routines, comparison, keyboard handling, AI fallback (stubbed), the existing widget, a cart adapter test double and offline PWA behavior. The standalone welcome and chat were visually reviewed on mobile and desktop, including light theme and product results. This does not establish live AI or production-store integration.
