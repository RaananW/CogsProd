import { expect, it } from 'vitest'
import { fileName } from './download'

it('leaves an ordinary name alone', () => {
  expect(fileName('The machine wakes up')).toBe('The machine wakes up')
})

it('takes out what a file name can not hold', () => {
  expect(fileName('  My / song: "take 2"?  ')).toBe('My song take 2')
  expect(fileName('...')).toBe('My song')
})
