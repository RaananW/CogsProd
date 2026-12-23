# Promo videos

Scripts that record videos of CogsProd from the running app, with its sound, a visible pointer and captions.

| Script | Video | About |
|---|---|---|
| `features.mjs` | `out/cogsprod-features.mp4` | What the app can do |
| `songs.mjs` | `out/cogsprod-songs.mp4` | A few bars of each built-in song |
| `long.mjs` | `out/cogsprod-build-a-part.mp4` | A new part for a song, built from an empty section |

Every video comes with an `.srt` file that holds the same captions with their times. The captions are also part of the picture.

## Record them again

You need Chrome and ffmpeg. Start the app first (`npm run dev` in the project folder), then:

```
cd promo
npm install
node features.mjs
```

A recording runs in real time. Chrome opens off the screen, so that nobody clicks in its window by accident. To watch it work, put the window on the screen: `PROMO_WINDOW=40,20 node features.mjs`.

`node features.mjs --dry` runs through a script fast without recording, and saves a picture at every caption in `out/board`. Use it to check a change to a script.

The recorder is `studio.mjs`. It uses a fresh browser profile, so your own saved songs are neither shown nor changed.
