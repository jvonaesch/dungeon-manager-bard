<!-- release-notes-base: v0.2.0-alpha -->
<!--
  Notes of the NEXT release, written while the work happens. The tag above is the latest release these notes were
  started after (none yet). Everything from the line "## Notes

- **A Spotify error that did not stop the music** (like "The Spotify login expired") disappears from the playback bar as soon as the song keeps playing.
- **Spotify errors are readable.** A long error in the playback bar shows in full when you hover it (and scrolls sideways), and pausing no longer shows a stray error.
- **Terms of use** now say clearly that no responsibility is taken for damage caused by the software; you are asked to accept them again.
- **Narrow screens.** On a narrow playback bar the cover disappears first and then the Spotify logo shrinks to its round icon; in the Music tab's header only the Spotify logo shows when "Bard" does not fit. The playback bar reaches the bottom edge of the phone screen.
- **Terms and privacy** are now also public web pages, linked from the login notice.
- **Playback bar on phones:** the play button is in the middle, the Spotify logo on the right (just the round icon when the bar is narrow), and the queue button disappears when there is no room.
- **Spotify in a phone's browser** now controls your Spotify app like the Android app does, instead of failing with "Spotify did not answer".
- **Add to queue** and **Play next** (the top of the queue, right after the current song) are in the right-click menu of every song in a playlist or album, and **Play next** also on playlist and album panels.
- **Several Bard tabs:** Ctrl+Shift on Bard's toolbar button opens one more tab next to the first (they share the music and the account); songs can be dragged from a playlist into the queue lists, also from one tab to another.
- **A narrow tab** hides the album of each song so the title and artist keep the room.
- **Swipe songs on a touch screen:** right adds the song to the queue, left plays it next.
- **Flatter buttons:** the small hexagon buttons (shuffle, queue, back…) show only their icon for now; hovering or switching on (shuffle) colours the icon.
- **Phone: the playback bar has no queue button** any more (the Queue tab is one tap away in the Music tab).
- **Phone: a bigger play button** in the playback bar.
- **The play button and the position slider** are coloured like the dice button everywhere: the blue-to-purple gradient in a soft ring (with a glow), and the played part and handle of the slider in the same gradient.
- **Now-playing page:** press the playback bar to open the Music tab on a page with the big cover and every control, including shuffle.
- **Play after current song** in the right-click menu of a playlist or album: the song that plays keeps playing and the rest of the list (Next up) becomes that playlist. A new setting makes this what the play button of a playlist or album does (its icon then has a line under the triangle).
- **Music that already plays on your Spotify device** shows up in Bard's bar and now-playing page as soon as Bard opens, so you can control it without starting a song here first.
- **The Music tab's settings** use switches instead of checkboxes.
- **The playback device dropdown** (and the folder dropdown of playlists) now look like the rest of the app.
- **On a phone** the playback bar hides while the now-playing page is open.
- **Spotify plays its own sequence.** Spotify songs that follow each other in the queue are handed to Spotify to play in order, so music keeps going with the screen off. A local file in the queue still plays at its place: Spotify plays its songs up to it, then Bard plays the file.
- **Spotify's upcoming songs** show in the queue's Next up by default when music was started in the Spotify app (or Next up would be empty).
- **Pressing play with Spotify closed** opens the Spotify app and starts the song there as soon as it is ready.
- **Queuing songs or playing a playlist after the current song** keeps the progress of the song that plays: the new order is handed to Spotify just before the song ends, so nothing stutters.
- **Songs no longer skip by themselves** between Spotify and local songs: a song that Spotify plays under another version of its link, or that it is still switching to, is not counted as ended.
- **Swiping songs:** the area behind a swiped song is the mana-blue gradient and the icon grows in from the side as you swipe. On the now-playing page you can swipe the whole card: right skips to the next song, left plays the one before again, and the neighbouring song's page turns in as you swipe.
- **Coming back to Bard after Spotify went on by itself** (Bard was in the background, or you changed the song in the Spotify app) no longer makes Bard fight it by skipping around: it follows what Spotify plays.
