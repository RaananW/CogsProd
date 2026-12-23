# CogsProd

A playful music maker for the browser, where every instrument is a cog.

**[Try it here](https://raananw.github.io/CogsProd/)**

![The machine playing Clockwork garden: a row of colourful cogs on one axle, with the spare cogs on a stand behind it, and the song’s sections below](docs/machine.jpg)

Each tooth on a cog is a note, and the taller the tooth, the higher the note. The cogs turn on one axle, and a bar above them plays every tooth that passes. Everything else is a cog too: effects, volume, speed, even the sound of a single note. One song cog swaps the others in and out, so in the end one big machine plays the whole song.

![Between two sections of a song, claws lift the cogs off the axle, put them away on the stand at the back and bring in the next ones](docs/changing.gif)

## What you can do

- Build songs from recorded instruments, drums, synth sounds and your own audio files
- Give each instrument its own effects, such as an echo on just the snare
- Press an instrument to open the cog machine inside it, and press its sound cog to shape a single note
- Make sections and put them in order on the song cog
- Start from a built-in song, such as *Clockwork garden* or *In the Hall of the Mountain King*

Your songs are saved in your own browser. You can save a song as an MP3 to play it anywhere, or as a song file to send to somebody, who can open it and go on with it.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```sh
npm install
npm run dev
```

Then open http://localhost:5188. The 3D machine needs a browser with WebGPU. Without it, you can still make music with the flat cogs.

`npm test` runs the tests, `npm run lint` looks for mistakes in the code, and `npm run build` makes a version to publish in `dist`. Every pull request is checked with all three. Every push to `main` is checked the same way and then published to GitHub Pages.

[PLAN.md](PLAN.md) explains the ideas behind the machine, what comes next, and where everything is in the code.

## Credits

Made by [Raanan Weber](https://github.com/RaananW).

The recorded instruments come from three free collections, all in the public domain (CC0 1.0):

- [Versilian Community Sample Library](https://github.com/sgossner/VCSL) and [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE), by Versilian Studios
- [FreePats](https://freepats.zenvoid.org), with the electric bass recorded by Andrea Biasior

Built with [Babylon Lite](https://github.com/BabylonJS/Babylon-Lite), [React](https://react.dev) and the [Fredoka](https://github.com/hafontia/Fredoka-One) typeface.

## Licence

The code is under the [Apache License 2.0](LICENSE). The recordings in `src/audio/recordings` are in the public domain.
