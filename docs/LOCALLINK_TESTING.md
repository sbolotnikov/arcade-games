# LocalLink testing

## Automated connectivity gate

Run the production build, then run the LocalLink browser test. The test starts a production Next.js server on loopback and uses two Chrome browser contexts with independent storage and identity keys. It first confirms the service worker can open the LocalLink route with browser HTTP offline emulation. This emulation also affects WebRTC on some Chromium environments, so the peer test separately blocks HTTP routes while leaving the local UDP network available.

## Physical-device acceptance (pending)

Install the production PWA on both devices from HTTPS while online. Wait for Offline Ready on each device. On each network below, disconnect external internet access while preserving the local network. Confirm an unrelated website cannot load on either device. Close and reopen both installed apps, open Nearby Multiplayer, and use the steps below.

1. On the host select Create Local Game. On the other device select Join Local Game, then scan all offer frames with the camera. On the host scan every answer frame. Repeat using an exported file or paste if the camera is unavailable.
2. On both devices confirm Connected and the opponent name. Send a different chat message in each direction, and check that diagnostics report a host candidate and show measured latency.
3. On each supported board complete a game and compare results and histories. Test blocked and out-of-turn moves, variant-specific captures, and all configured rules. Return to the lobby and start a different game without disconnecting.
4. During a match, lock and unlock the guest, switch apps, interrupt Wi-Fi briefly, and restore it. Refresh or close the app, re-pair, and verify that the recovered board and history match on both devices.
5. With internet still unavailable, cold-launch both PWAs again, open scanner and diagnostics, and test each supported board.

Run the sequence with Android to Android, Android hotspot to iPhone, iPhone hotspot to another device where the OS permits, and both devices on a shared Wi-Fi router with its WAN disconnected. Record the device models, OS and browser versions, build, network topology, internet state, QR/manual pairing, ICE state, gameplay and recovery results, and observed issues. An iPhone Personal Hotspot may require cellular service to remain enabled. If it does, mark the no-WAN hotspot setup unavailable and repeat with a WAN-less Wi-Fi router.

A loopback Chrome test does not verify physical mDNS resolution, mobile hotspot client isolation, Android/iOS pairing, real camera permissions, or mobile operating system suspension.

## Commands and coverage

Run `yarn test:locallink` for QR framing and decoding, protocol validation, digest agreement, stale and invalid moves, and deterministic ruleset regressions. Run `yarn lint:locallink` for the new scopes. After `yarn build`, run `yarn test:locallink:browser` with an installed Chrome (or set `LOCALLINK_BROWSER_CHANNEL` to another supported Chromium channel).

The browser suite pairs two independent peers, tests both directions of chat and latency, completes an Othello game and accepts a rematch, plays timed Chess with a takeback and recovery after reload, exercises both Checkers variants and an agreed draw, completes a Renju game, and opens the existing arcade Chess modes. Camera access, QR alignment on physical screens, mobile offline launch and real hotspot networking remain in the physical-device checklist above.
