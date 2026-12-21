// What the "What's new" sheet shows after an update, newest first.
// Add a block here for every release. v must match versionName in app/build.gradle.kts.
// i is an icon name from extras.js (ICONS).
window.__sovrnNotes = [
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
