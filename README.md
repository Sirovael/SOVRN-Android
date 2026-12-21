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
- The background takes its colours from the cover of the song that is playing, as slowly moving light.
- Glass mini player and a see-through tab bar, with animations throughout.
- Moves with the music: particles, background glow, a ring visualiser round the cover and a spectrum in the mini player all follow the beat.
- Animated SOVRN logo at the top of Home.
- Settings, then Customize: colour themes, background style (Aurora, Glow, Album blur, Pure black), motion speed, sparkles, film grain, glass blur and darkness, roundness, mini player style and a spinning vinyl cover.
- Swipe the cover or the mini player to change song. Double-tap a side of the cover to jump 10 seconds.
- Sleep timer and Share in Now playing.
- Recent searches on the Search tab.
- Opens with the song, the place in it and the queue you had last time.
- Songs that fail to load are tried again with a fresh link, and playback carries on when the internet comes back.
- Library backup in Settings: save Liked songs and playlists to a file, and load them on another phone.
- Updates install from inside the app: Settings, then Update. The first time, Android asks you to let SOVRN install apps. After an update, SOVRN shows what is new.
- The Back button closes pop-ups, then returns to Home.

The desktop-only YouTube Recommended tab and the video player are left out of the phone version.

## How it works

The interface is the desktop app's `src/index.html`, shown in a WebView. These files replace the Electron parts:

- `app/src/main/assets/shim.js` stands in for Electron and Node: search, lyrics, radio and playlist import run in the page, and their web requests go through the app so they are not blocked by the browser.
- `app/src/main/assets/phone.css` and `phone.js` lay the interface out for a phone and connect it to the notification controls and the Back button.
- `app/src/main/assets/extras.css` and `extras.js` add the phone-only features, such as the sleep timer, saved session and library backup.

Streams are found with [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (`Resolver.kt`) and served to the page from `http://127.0.0.1:47822`, the same address the desktop app uses.

## Build

You need JDK 17 and the Android SDK (platform 34).

```sh
tools/sync-ui.sh ../SOVRN/src     # copy the desktop interface in (optional, a copy is checked in)
./gradlew assembleRelease         # app/build/outputs/apk/release/app-release.apk
./gradlew testReleaseUnitTest     # live check that YouTube and SoundCloud streams still resolve
```

Without a `keystore.properties` file the release build is signed with the debug key.

For each release, raise `versionCode` and `versionName` in `app/build.gradle.kts` and add a block for that version to `app/src/main/assets/whatsnew.js`. The app shows it once after the update.

## Live preview

`tools/preview.sh` opens the app's screens in a desktop browser, inside a phone frame.
The phone view reloads by itself each time a file in `app/src/main/assets` changes.
A side panel shows the task in progress, its steps, recent activity and the files changed last.
Set the panel with `tools/step.sh` (`task`, `next`, `say`, `done`, `clear`).
Search, lyrics and imports work in the preview. Audio does not: streams come from the Kotlin side on the phone.

## License

GPL-3.0-or-later, the same as SOVRN.
