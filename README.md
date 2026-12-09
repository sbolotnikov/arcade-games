<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1pDgjVQsrZTF0LmoC0m0K_VIr9uKzcF63

## Run Locally

**Prerequisites:**  Node.js


1. Install dependencies:
   `npm install`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`

## LocalLink nearby multiplayer

Install the arcade PWA on both devices while online. Open **Nearby Multiplayer** from the front screen, gallery, or a supported board game's mode controls. Wait for **Offline Ready** on both devices before disconnecting from the internet.

1. Connect the devices to the same Wi-Fi network or hotspot.
2. On the host choose **Create Local Game**. On the other device choose **Join Local Game** and scan the host's offer.
3. On the host scan the guest's answer. Copy/paste and local pairing files also work when camera scanning is unavailable. Scan every frame if a code has multiple frames.
4. Confirm the opponent and compare the verification code. The host selects a game and invites the guest, the guest accepts, and the host starts the match.

Nearby play supports Chess, Checkers, Russian Checkers, Othello, Renju, Backgammon, and Tile Rummy. Players can return to the lobby after a match and play another game on the same connection. If a connection cannot recover, the original host can re-pair and select **Resume saved match**.

WebRTC uses local host candidates, so a hotspot or guest network that isolates its clients can prevent connection. Try a shared Wi-Fi network. If camera permission is unavailable, use manual pairing. For a cold offline launch, verify the production app's cache before leaving internet coverage.

- `yarn dev` starts development.
- `yarn build` and `yarn start` run the production PWA.
- `yarn test:locallink` runs the protocol and engine tests.
- `yarn lint:locallink` checks the feature's source.
- After building, `yarn test:locallink:browser` runs the real two-context Chrome test.

See [architecture](docs/LOCALLINK_ARCHITECTURE.md), [protocol](docs/LOCALLINK_PROTOCOL.md), [testing](docs/LOCALLINK_TESTING.md), [security](docs/LOCALLINK_SECURITY.md), and [limitations](docs/LOCALLINK_LIMITATIONS.md).

## Android and iOS development

The [Capacitor guide](docs/CAPACITOR.md) covers bundled offline builds, platform setup, signing, LocalLink compatibility, and the physical-device acceptance matrix. Use `yarn build:native` for the static bundle or `yarn cap:sync android` to rebuild and copy it into the Android project.
