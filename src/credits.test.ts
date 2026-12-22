import { expect, it } from 'vitest'
import { CATALOGS } from './credits'
import { SOUNDS } from './model'

it('credits every recorded instrument, once', () => {
  const recorded = SOUNDS.filter((s) => s.recorded).map((s) => s.id)
  expect(CATALOGS.flatMap((c) => c.sounds).sort()).toEqual(recorded.sort())
})
