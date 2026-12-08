# Changes and remaining launch items

## Changes
- A — Quiz: saved failed-attempt count; first failed attempt retries; second failed attempt shows the requested message and Continue action; the timer timeout is counted as an incorrect answer.
- B — Login: accepts the requested Radha Rani spelling variants, shows the short hint after three wrong tries, centers the gold rule, uses 16px input text, scrolls the focused field into view, and shows the Safari note in common in-app browsers.
- C — Audio: all 16 tracks are included in order as stripped, 160 kbps MP3s. Login stays silent; the dock is visible on the main universe map with playback disabled until Music by Yours Truly is reached, then tapping a track row starts playback; the persistent player supports seek, previous/next, looping auto-advance and Media Session controls. Track 3 has the “Our First Song” badge. Voice/video playback pauses music and resumes it only if it was playing. The mini-player uses numbered circular badges and no cover art. Completing the final planet opens the full-screen birthday message; tapping after 2.6 seconds returns to the open universe.
- D — Unfinished content: bracketed editorial blocks render hidden; missing gallery images remove their cards; the voice placeholder toast and intro-video placeholder copy are removed. Music is populated with all supplied tracks.
- E — Assets: traveler artwork loads from four resized transparent PNGs under 70 KB each. Songs are stripped and re-encoded to 160 kbps MP3. The supplied video is optimized as a 720p H.264/AAC fast-start MP4 with poster. Gallery images, URLs and captions are unchanged.
- F — Visual polish: map camera frames the next stop higher and larger on phones; map supports two-finger pinch zoom anchored between fingers and resumes one-finger panning when one finger lifts; fixed player and traveller text tuck away when they would cover controls; traveller text fades on section scrolling and quiz start, and leaves the completion button clear; locked worlds are more visible; the clipped planet filter is removed/expanded; the traveller bubble auto-dismisses; starfield density is increased, DPR is capped at 2 and animation pauses in hidden tabs; small navigation labels are raised to 11px; screen transitions are 250ms; saved visits open directly on the map.
- G — Easter eggs: added two hidden stars that reveal verbatim lines from existing reasons and quiz content.
- H — Privacy: added noindex metadata, neutral Open Graph metadata, `robots.txt`, Cloudflare Pages/Netlify `_headers`, guarded storage access (already present), and the in-app browser note.
- I — Copy: fixed only “An year”, “muhe”, and the specified quiz question.

## Needs me
- Confirm audio playback, iOS lock-screen controls, and video playback/fullscreen on the target iPhone and headphones. Confirm HTTP Range seeking on the deployment host.
- Gallery media remains hotlinked from its existing image host because you asked to leave those images as they are. This means gallery loading still needs internet and makes it an exception to the no-remote-request rule.
- Remaining unusual personal phrasing was left as written, including “happpiiieeeness”, “thicks and thins”, “atleast”, and the intentionally playful Hinglish in the birthday letters and quiz fail message.

## Verification and launch
- `node --check app.js` and `node --check content.js` pass. The site was opened in desktop Safari and its saved map rendered. Playwright is not installed here, so the requested WebKit/Chromium viewport matrix, console-warning audit, slow-4G run, dummy-track run, and iPhone keyboard/headphone checks could not be completed in this environment.
- See `PRE-LAUNCH.md` and `README-DEPLOY.txt` for deployment and real-iPhone checks. The complete project and zip are ready in `outputs/`.
