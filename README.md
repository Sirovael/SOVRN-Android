# SOVRN for Android

<img src="docs/banner.svg" width="100%" alt="SOVRN on your phone. Free, no ads, no tracking.">

<a href="https://github.com/Sirovael/SOVRN-Android/releases/latest"><img src="docs/download.svg" width="100%" alt="Download the APK"></a>

This is the Android version of [SOVRN](https://github.com/Sirovael/SOVRN), the free music player. It runs the same interface as the desktop app, laid out for a phone.

<img src="docs/search.svg" width="33.3%" alt="Search in six music sources"><img src="docs/library.svg" width="33.3%" alt="Playlists, downloads and music files"><img src="docs/look.svg" width="33.3%" alt="Settings for the look, with colour themes">

## Install

1. Open the [latest release](https://github.com/Sirovael/SOVRN-Android/releases/latest) on your phone.
2. Download `SOVRN-<version>.apk`.
3. Open it and allow installing from your browser or file manager when Android asks.

Needs Android 8.0 or newer.

## What works

<details open>
<summary><b>Finding and playing</b></summary>

- Search YouTube, YouTube Music, SoundCloud, Deezer, Apple Music and Audius, or all at once.
- A queue you can reorder by touch, Play next, radio from any song, and similar songs when the queue ends.
- A phone-style player: mini player above the tab bar, tap or swipe up for full-screen Now playing, swipe down to close.
- Playback in the background, with controls in the notification and on the lock screen.
- Synced lyrics, playlists, Liked songs, the queue, mixes, the equalizer and the visualizers.
- Swipe the cover or the mini player to change song. Double-tap a side of the cover to jump 10 seconds.
- Sleep timer and Share in Now playing.
- Recent searches on the Search tab.
- Opens with the song, the place in it and the queue you had last time.
- Songs that fail to load are tried again with a fresh link, and playback carries on when the internet comes back.

</details>

<details>
<summary><b>Your library</b></summary>

- One account for phone and PC: log in with your email and your playlists, likes and history are the same on both.
- Downloads: single songs or whole playlists, kept inside the app and playable without internet. Only over Wi-Fi unless you allow mobile data.
- Music files that are already on the phone, from Library, Music files.
- Playlist tools: find, sort, remove doubles, copy, pin to Home, export as `.m3u8`.
- The heart opens Save to: pick Liked songs and any playlists for the song, or make a new playlist.
- Import Spotify and YouTube playlists.
- Your stats: what you played most, by day, month and year.
- A copy of your library every day, the last ten are kept.
- Library backup in Settings: save Liked songs and playlists to a file, and load them on another phone.

</details>

<details>
<summary><b>Look and sound</b></summary>

- Two designs: Serpantinum, the look of the PC app in the colours of your wallpaper (Android 12 and newer), and Classic, the look before 1.6.0.
- The cover is a turning disc on Home and in Now playing, inside a ring that moves with the music.
- In Classic: moving light in the colours of the cover, a glass mini player, particles that follow the beat and the animated SOVRN logo.
- Settings, then Look: colour themes, backgrounds, motion, corners, panels, tab shapes, loading animations, the wave of the seek bar and more.
- Settings, then Sound: crossfade between songs, fades, volume boost, even loudness, night mode and reverb.
- Equalizer button in Now playing.

</details>

<details>
<summary><b>The app itself</b></summary>

- Updates install from inside the app: Settings, then Update. The first time, Android asks you to let SOVRN install apps. After an update, SOVRN shows what is new.
- The Back button closes pop-ups, then returns to Home.

</details>

The desktop-only YouTube Recommended tab and the video player are left out of the phone version.

## How it works

The interface is the desktop app's `src/index.html`, shown in a WebView, with the shared parts of its `src/desk/` and `src/account/` in `app/src/main/assets/desk/`. `tools/sync-ui.sh` copies both and adapts them, so change those files in the desktop project. These files replace the Electron parts:

- `app/src/main/assets/shim.js` stands in for Electron and Node: search, lyrics, radio and playlist import run in the page, and their web requests go through the app so they are not blocked by the browser.
- `app/src/main/assets/phone.css` and `phone.js` lay the interface out for a phone and connect it to the notification controls and the Back button.
- `app/src/main/assets/studio.js` holds the settings that the desktop app keeps in its own Settings window.
- `tools/serp.css` is the Serpantinum design for the phone. `tools/build-css.sh` turns it into `app/src/main/assets/serp.css`.
- `Cloud.kt` and `Account.kt` talk to the account server. The login is encrypted with a key from the Android Keystore and never reaches the page.
- `app/src/main/assets/more.js` holds the queue, radio and playlist tools, `downloads.js` the pages for downloads and music files.
- `Songs.kt` keeps songs in blocks of 64 KB, so what was played, loaded ahead or downloaded is never loaded twice. `Downloads.kt` downloads in the background, `Covers.kt` and `Kept.kt` keep covers, lyrics and the daily copies, `Local.kt` lists the music files on the phone.
- `app/src/main/assets/extras.css` and `extras.js` add the phone-only features, such as the sleep timer, saved session and library backup.

Streams are found with [NewPipe Extractor](https://github.com/TeamNewPipe/NewPipeExtractor) (`Resolver.kt`) and served to the page from `http://127.0.0.1:47822`, the same address the desktop app uses. SoundCloud delivers songs as many short pieces, which `Joined.kt` hands to the player as one file.

## Privacy

Downloads, music files, background pictures and the daily copies stay on the phone. If you switch on "Skip the parts of YouTube videos that are not music", SOVRN asks sponsor.ajay.app with a part of the scrambled video ID.

Your account is used for one thing: keeping your library the same on every device you log in on. If you used SOVRN before accounts existed, you can choose Later and everything stays on your phone.

Saved with your account, in Google Firebase: your email address, your password (Firebase keeps only a scrambled form of it), playlists, liked songs, saved mixes, songs you played and when, listening time per day, recent searches and settings. The [privacy policy](https://github.com/Sirovael/SOVRN#privacy-policy) of SOVRN has the details.

Settings, then Account, then Delete account removes your account and everything saved with it.

## Build

You need JDK 17 and the Android SDK (platform 34).

```sh
tools/sync-ui.sh ../SOVRN/src     # copy the desktop interface in (optional, a copy is checked in)
./gradlew assembleRelease         # app/build/outputs/apk/release/app-release.apk
./gradlew testDebugUnitTest       # accounts (needs Node), the song store and a live check that YouTube and SoundCloud still play
```

Without a `keystore.properties` file the release build is signed with the debug key.

For each release, raise `versionCode` and `versionName` in `app/build.gradle.kts` and add a block for that version to `app/src/main/assets/whatsnew.js`. The app shows it once after the update.

Debug builds install next to the released app, as `dev.sirovael.sovrn.debug`. `tools/test/phone.mjs` walks through sign-up and syncing in a debug build on a connected phone or emulator, against the stand-in server `tools/test/cloud.mjs`.

## Live preview

`tools/preview.sh` opens the app's screens in a desktop browser, inside a phone frame.
The phone view reloads by itself each time a file in `app/src/main/assets` changes.
A side panel shows the task in progress, its steps, recent activity and the files changed last.
Set the panel with `tools/step.sh` (`task`, `next`, `say`, `done`, `clear`).
Search, lyrics and imports work in the preview. Audio does not: streams come from the Kotlin side on the phone.

## License

GPL-3.0-or-later, the same as SOVRN.
