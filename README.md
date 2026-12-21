# SOVRN for Android

SOVRN, the free music player, on your phone. No ads, no subscriptions, no tracking.

This is the Android version of [SOVRN](https://github.com/Sirovael/SOVRN). It runs the same interface as the desktop app, laid out for a phone.

<p>
  <img src="docs/home.png" width="240" alt="Home">
  <img src="docs/search.png" width="240" alt="Search">
  <img src="docs/settings.png" width="240" alt="Settings">
</p>

## Install

1. Open the [latest release](https://github.com/Sirovael/SOVRN-Android/releases/latest) on your phone.
2. Download `SOVRN-<version>.apk`.
3. Open it and allow installing from your browser or file manager when Android asks.

Needs Android 8.0 or newer.

## What works

- Search YouTube, YouTube Music, SoundCloud, Deezer, Apple Music and Audius, or all at once.
- A phone-style player: mini player above the tab bar, tap or swipe up for full-screen Now playing, swipe down to close.
- The heart opens Save to: pick Liked songs and any playlists for the song, or make a new playlist.
- Equalizer button in Now playing.
- Playback in the background, with controls in the notification and on the lock screen.
- Synced lyrics, playlists, Liked songs, the queue, mixes, the equalizer and the visualizers.
- Import Spotify and YouTube playlists.
- The background takes its colours from the cover of the song that is playing.
- Updates install from inside the app: Settings, then Update. The first time, Android asks you to let SOVRN install apps.
- The Back button closes pop-ups, then returns to Home.

The desktop-only YouTube Recommended tab and the video player are left out of the phone version.

## How it works

The interface is the desktop app's `src/index.html`, shown in a WebView. Two small files replace the Electron parts:

- `app/src/main/assets/shim.js` stands in for Electron and Node: search, lyrics, radio and playlist import run in the page, and their web requests go through the app so they are not blocked by the browser.
- `app/src/main/assets/phone.css` and `phone.js` lay the interface out for a phone and connect it to the notification controls and the Back button.

Streams are found with [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (`Resolver.kt`) and served to the page from `http://127.0.0.1:47822`, the same address the desktop app uses.

## Build

You need JDK 17 and the Android SDK (platform 34).

```sh
tools/sync-ui.sh ../SOVRN/src     # copy the desktop interface in (optional, a copy is checked in)
./gradlew assembleRelease         # app/build/outputs/apk/release/app-release.apk
./gradlew testReleaseUnitTest     # live check that YouTube and SoundCloud streams still resolve
```

Without a `keystore.properties` file the release build is signed with the debug key.

## License

GPL-3.0-or-later, the same as SOVRN.
