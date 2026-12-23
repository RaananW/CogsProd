import type { RecordedId } from './model'

/** Everything in the app that others made. The About page shows it. */

export interface Credit {
  name: string
  url: string
  by: string
  license: string
  licenseUrl: string
}
export interface SampleCatalog extends Credit {
  /** The instruments that come from it. */
  sounds: RecordedId[]
}

export const AUTHOR = { name: 'Raanan Weber', url: 'https://github.com/RaananW' }
export const CODE = 'https://github.com/RaananW/CogsProd'

const CC0 = { license: 'Public domain (CC0 1.0)', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' }

/** Every recorded instrument has to be in one of these. A test checks that. */
export const CATALOGS: SampleCatalog[] = [
  {
    name: 'Versilian Community Sample Library', url: 'https://github.com/sgossner/VCSL', by: 'Versilian Studios', ...CC0,
    sounds: ['piano', 'harp', 'glockenspiel', 'concertmarimba', 'kick', 'snare', 'clap', 'hat', 'tom', 'vibraphone', 'kalimba', 'tenorsax', 'shaker', 'conga'],
  },
  {
    name: 'VSCO 2 Community Edition', url: 'https://github.com/sgossner/VSCO-2-CE', by: 'Versilian Studios', ...CC0,
    sounds: ['strings', 'flute', 'upright', 'trumpet', 'clarinet'],
  },
  {
    name: 'FreePats', url: 'https://freepats.zenvoid.org', by: 'the FreePats project, with the bass recorded by Andrea Biasior', ...CC0,
    sounds: ['guitar', 'electricbass'],
  },
]

export const TOOLS: (Credit & { use: string })[] = [
  {
    name: 'Babylon Lite', url: 'https://github.com/BabylonJS/Babylon-Lite', by: 'the Babylon.js team', use: 'Draws the machine in 3D',
    license: 'Apache 2.0', licenseUrl: 'https://github.com/BabylonJS/Babylon-Lite/blob/HEAD/LICENSE',
  },
  {
    name: 'React', url: 'https://react.dev', by: 'Meta and contributors', use: 'Runs the buttons and panels',
    license: 'MIT', licenseUrl: 'https://github.com/facebook/react/blob/main/LICENSE',
  },
  {
    name: 'wasm-media-encoders', url: 'https://github.com/arseneyr/wasm-media-encoders', by: 'arseneyr, around the LAME encoder of the LAME project', use: 'Makes the MP3 when you save a song as a sound file',
    license: 'MIT, and LGPL for LAME', licenseUrl: 'https://github.com/arseneyr/wasm-media-encoders/blob/master/LICENSE',
  },
  {
    name: 'Fredoka', url: 'https://github.com/hafontia/Fredoka-One', by: 'the Fredoka Project Authors', use: 'The typeface',
    license: 'SIL Open Font License 1.1', licenseUrl: 'https://openfontlicense.org',
  },
]
