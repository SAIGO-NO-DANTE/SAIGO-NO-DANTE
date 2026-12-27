import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { expect, it } from 'vitest'

// Consent to the terms happens on the login page; any other direct Google sign-in would skip it.
it('starts Google sign-in only from the login page', () => {
  const files = execFileSync('git', ['ls-files', '-z', 'app', 'components', 'features', 'hooks', 'lib'], { encoding: 'utf8' })
    .split('\0').filter(file => /\.tsx?$/.test(file) && existsSync(file))
  const callers = files.filter(file => /\bsignIn\(/.test(readFileSync(file, 'utf8')))
  expect(callers).toEqual(['app/[lang]/login/LoginClient.tsx'])
})
