import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'

if (process.argv.length !== 3) {
  console.error('사용법: node .agents/skills/saigo-release/scripts/check-env.mjs <파일>')
  process.exit(1)
}

try {
  const example = parseEnv(readFileSync(new URL('../../../../.env.example', import.meta.url), 'utf8'))
  const env = parseEnv(readFileSync(process.argv[2], 'utf8'))
  const keys = Object.keys(example)
  const missing = keys.filter(key => !Object.hasOwn(env, key))
  const empty = keys.filter(key => env[key] === '')
  const extra = Object.keys(env).filter(key => !Object.hasOwn(example, key))
  console.log(JSON.stringify({ expected: keys.length, missing, empty, extraCount: extra.length }, null, 2))
} catch {
  // Parsers and filesystem errors can include fragments of the input or a private path.
  console.error('환경 파일 또는 예제를 읽지 못했습니다. 경로와 파일 형식을 확인하세요.')
  process.exitCode = 1
}
