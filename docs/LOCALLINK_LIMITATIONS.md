# LocalLink platform limitations

- Use a current PWA or browser with a secure context, WebRTC data channels, Web Crypto, and gzip streams. Install while online and wait for Offline Ready on each device. Loopback HTTP works for local development; unrelated HTTP origins do not provide the needed secure APIs.
- Android and iOS hardware testing is pending. Hotspot behavior varies. Client isolation, firewall and platform local-network permissions can block candidate checks. mDNS host candidates must be reachable and resolvable by the other device. Try a shared non-guest Wi-Fi router if the hotspot cannot pass peer traffic.
- Some iPhone Personal Hotspot configurations depend on cellular service. A WAN-less Wi-Fi router is an alternative for testing true internet isolation.
- Camera access requires permission. Scan every displayed frame or use the full copied text or local file. Capturing frames on real cameras and scanning in low light still need physical testing.
- Mobile background execution can suspend the camera, the JavaScript clock and/or WebRTC. A suspended peer may recover on the same channel. After a tab reload, application close or terminal connection failure, exchange new codes with the original host before recovering the saved match.
- Renju uses the arcade's existing strict foul implementation and freestyle option, with no swap opening. Nearby Checkers records individual forced jumps and preserves the current player's turn until the path completes.
- LocalLink does not provide automatic discovery, external relays, anonymous internet matchmaking, tournament-grade clocks, a native transport, or cloud save. A future Capacitor integration can implement the existing transport boundary while retaining the protocol and game rules.
- Project-wide lint still reports pre-existing errors across arcade modules. The production build performs TypeScript validation and the LocalLink lint command covers the new feature separately.

An abrupt browser shutdown can restore clock balances from the last persisted checkpoint. State after the last committed move is retained.
