# A Universe just for You

A private, no-build birthday and memories website made with plain HTML, CSS, and JavaScript. The journey has nine planets, including a poetry planet and a warm closing planet. There is no proposal scene.

## Run the site

From this folder, start a local static server:

```sh
python3 -m http.server 8000
```

Open `http://localhost:8000`. Keep the server terminal open while reviewing. Use a hard refresh after changing files so the browser loads the latest scripts and styles.

## Finish the personal writing

Replace each square-bracket prompt in [`content.js`](content.js). The page displays these prompts until you replace them. [`CONTENT-CHECKLIST.md`](CONTENT-CHECKLIST.md) lists each section, where it appears, and the exact writing to prepare.

The fixed labels, planet names, opening question, map title, and layout are in `app.js` and `index.html`. Personal stories, poems, notes, and media paths are in `content.js`.

## Add songs, videos, photos, and voice notes

There is no upload button inside this static website. Put media files in the project's `assets/` folder, then set their paths in `content.js`. You can also attach media in this chat and ask me to add it to the site; I can place the files in `assets/` and connect them to the right section.

### Songs

Copy MP3 or M4A files into `assets/`. Set `src`, and optionally `cover`, on a track entry in `content.js`:

```js
{ title: "Our Song", artist: "Artist Name", src: "assets/our-song.mp3", cover: "assets/our-song.jpg", note: "A little memory" }
```

The bottom player appears after the Music by Yours Truly planet is visited. Select a song in that planet, then use the player to play, pause, seek, change tracks, or jump back to Music.

### Video

The opening slide supports one intro video. Copy an MP4 into `assets/`, then set `introVideo: "assets/intro.mp4"` in `content.js`. Add an optional poster image with `introPoster: "assets/intro-poster.jpg"`. For a phone-friendly file, export H.264 MP4 around 720p and keep the file size reasonable. Other videos do not yet have a content slot.

### Photos and voice notes

- For each gallery picture, set `gallery[i].image` and `gallery[i].caption`.
- For a joke voice note, set `jokes[i].audio` to a path such as `assets/voice-note.m4a`.
- The character PNGs are already present in `assets/`.

## Publish the finished site

After replacing prompts and adding media, review it locally, then publish the whole `aarna-universe` folder as a static site. Include `index.html`, `styles.css`, `app.js`, `content.js`, and the complete `assets/` folder. No build command is required. The site stores progress in the current browser only; progress does not sync across devices.

## Privacy note

The answer gate is checked in client-side JavaScript. It is a playful entrance, not real access control; anyone with the published files can inspect the answer and content. Avoid putting anything in a public copy that you would not want its recipient to access.
