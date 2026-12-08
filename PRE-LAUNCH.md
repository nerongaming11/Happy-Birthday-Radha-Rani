# A Universe just for You — pre-launch checklist

## To fill in
- Add the songs to `content.js` in `tracks` with each title, artist, source path and optional cover. The player is safe while the array is empty.
- Add the intro video path and optional poster in `content.js`. The existing video block is intentionally unchanged.
- Gallery images and URLs were left untouched as requested.

## Deploy
- Upload the contents of this project folder to Netlify or Cloudflare Pages, including `assets/`, `robots.txt`, and `_headers`.
- Keep the site private by sharing the link only with the intended recipient. `noindex` and robots rules discourage indexing; they do not password-protect the site.

## Before sending
- Open the deployed link on a real iPhone in Safari. Check the login with keyboard open, headphones, one song, a voice note if added, map dragging and two-finger pinch zoom, the visible-but-locked map player before Music, playback after reaching Music, timed quiz, long letters, and the full-screen birthday reveal/tap delay.
- Also check Safari landscape and one iPad size, then verify progress survives a reload.
- Gallery images continue to load from their current image-host URLs, so they require a network connection.
