// What the "What's new" sheet shows after an update, newest first.
// Add a block here for every release. v must match versionName in app/build.gradle.kts.
// i is an icon name from extras.js (ICONS).
window.__sovrnNotes = [
  { v: '1.6.0', items: [
    { i: 'down', t: 'Downloads', d: 'Hold a song and choose Download, or press the arrow on a playlist. Downloads stay inside SOVRN and play without internet. New songs in a downloaded playlist follow by themselves.' },
    { i: 'bolt', t: 'Much faster', d: 'Songs start in about half the time, the next one is ready before you need it, and songs you played before start at once. The app itself also opens faster.' },
    { i: 'queue', t: 'A real queue', d: 'See what comes next, move songs with your finger, play a song next, shuffle or clear the rest, or save it all as a playlist.' },
    { i: 'radio', t: 'Radio', d: 'Start a radio from any song, or let SOVRN go on with similar songs when the queue ends (Settings, Sound).' },
    { i: 'box', t: 'Playlist tools', d: 'Find, sort, remove doubles, copy, pin to Home and export. Every song has a menu behind its three dots.' },
    { i: 'phone', t: 'Music files', d: 'Songs that are already on your phone play in SOVRN too. Open them from Library.' },
    { i: 'look', t: 'More looks', d: 'Ten new colour sets, your own colour, your own background picture, fonts, lyrics your way, and looks you can save.' },
    { i: 'back', t: 'Daily copies', d: 'SOVRN keeps your library of the last ten days, just in case.' },
    { i: 'user', t: 'One account, all your music', d: 'Log in with your email and your playlists, likes and history are the same on your phone and your PC.' },
    { i: 'flower', t: 'Serpantinum design', d: 'The look of the PC app: calm panels in the colours of your wallpaper, shapes that change behind the tabs and a seek bar that flows. The old look is still there: Settings, Look, Classic.' },
    { i: 'disc', t: 'The disc', d: 'Your cover turns on Home and in Now playing, inside a ring that moves with the music.' },
    { i: 'shape', t: 'Shape it yourself', d: 'Corners, panels, tab shapes, loading animations, the wave of the seek bar and more.' },
    { i: 'fade', t: 'Crossfade', d: 'One song blends into the next, also when you skip. Set how long in Settings, Sound.' },
    { i: 'sound', t: 'Sound page', d: 'Volume boost, night mode, even loudness, reverb, stereo width and 8D audio.' },
    { i: 'stats', t: 'Your stats', d: 'What you played most, when, and for how long. Open it from Library.' },
    { i: 'fix', t: 'Fixed', d: 'SoundCloud songs that stayed at 0:00 play again, and jumping to a later part of a song lands in the right place.' },
    { i: 'fix', t: 'Also fixed', d: 'Shuffle knows the next song in time, songs with a dead link get two new tries, and odd song names can no longer upset the page.' }
  ] },
  { v: '1.5.0', items: [
    { i: 'spark', t: "What's new", d: 'After an update, SOVRN reloads and shows you what changed. Open it again any time from Settings.' },
    { i: 'back', t: 'Picks up where you left off', d: 'Your song, your place in it and your queue are still there when you reopen the app.' },
    { i: 'swipe', t: 'Swipe to change song', d: 'Swipe left or right on the cover or the mini player. Double-tap a side of the cover to jump 10 seconds.' },
    { i: 'moon', t: 'Sleep timer', d: 'In Now playing. Pick a time or the end of the song; the music fades out softly.' },
    { i: 'share', t: 'Share a song', d: 'Send the song you are playing to anyone.' },
    { i: 'lock', t: 'Better lock screen', d: 'A progress bar you can drag, and the music pauses when you unplug your headphones.' },
    { i: 'search', t: 'Recent searches', d: 'Your last searches are one tap away, and there is a button to clear the search box.' },
    { i: 'box', t: 'Back up your library', d: 'Save your liked songs and playlists to a file and load them on another phone.' },
    { i: 'fix', t: 'Fixed', d: 'Searching no longer changes the song in the player. Songs that fail to load are tried again with a fresh link. The equalizer lightning is back.' },
    { i: 'bolt', t: 'Lighter on the battery', d: 'Much less work while the screen is off.' }
  ] },
  { v: '1.4.3', items: [
    { i: 'fix', t: 'Visual fixes', d: 'Home headings, the update notice, playlist pages and the Settings header.' }
  ] },
  { v: '1.4.2', items: [
    { i: 'bolt', t: 'Smoother Now playing', d: 'And a photo picker for playlist covers.' }
  ] }
];
