import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import { scripts } from '../../../package.json'

function build(name: 'build:assist-worker' | 'build:assist-ocr', files: Record<string, string>) {
  const [command, script, ...args] = scripts[name].split(' ')
  expect(command).toBe('node')

  const cwd = mkdtempSync(join(tmpdir(), 'assist build-'))
  onTestFinished(() => rmSync(cwd, { recursive: true, force: true }))
  for (const [file, content] of Object.entries(files)) {
    const path = join(cwd, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
  }
  const result = spawnSync(process.execPath, [resolve(script), ...args], { cwd, encoding: 'utf8' })
  const output = join(cwd, 'public/models')
  return {
    status: result.status,
    stderr: result.stderr,
    read: (path: string) => readFileSync(join(output, path), 'utf8'),
    list: (path: string) => readdirSync(join(output, path)).sort(),
  }
}

describe('assist worker builds', () => {
  it('bundles both scene workers and copies the ONNX script and binary without requiring OCR', () => {
    const result = build('build:assist-worker', {
      'features/assist/lib/scene-worker.ts': 'self.postMessage("scene ready")',
      'features/assist/lib/frame-tape-worker.ts': 'self.postMessage("frame ready")',
      'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs': 'loader',
      'node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm': 'binary',
      'public/models/assist-scene/scene.onnx': 'existing model',
    })
    expect(result.status, result.stderr).toBe(0)
    expect(result.read('assist-scene/scene-worker.js')).toContain('scene ready')
    expect(result.read('assist-scene/frame-tape-worker.js')).toContain('frame ready')
    expect(result.read('assist-scene/ort-wasm-simd-threaded.asyncify.mjs')).toBe('loader')
    expect(result.read('assist-scene/ort-wasm-simd-threaded.asyncify.wasm')).toBe('binary')
    expect(result.read('assist-scene/scene.onnx')).toBe('existing model')
  })

  it('builds OCR independently with just the LSTM scripts and all three language files', () => {
    const result = build('build:assist-ocr', {
      'features/assist/lib/ocr-worker.ts': 'self.postMessage("ocr ready")',
      'node_modules/tesseract.js/dist/worker.min.js': 'tesseract worker',
      'node_modules/tesseract.js-core/core-lstm.wasm.js': 'base',
      'node_modules/tesseract.js-core/core-simd-lstm.wasm.js': 'simd',
      'node_modules/tesseract.js-core/core-lstm.wasm': 'unused binary',
      'node_modules/tesseract.js-core/core.wasm.js': 'unused script',
      'node_modules/@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz': 'ko',
      'node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz': 'en',
      'node_modules/@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz': 'ja',
    })
    expect(result.status, result.stderr).toBe(0)
    expect(result.read('assist-ocr/ocr-worker.js')).toContain('ocr ready')
    expect(result.read('assist-ocr/tesseract-worker.min.js')).toBe('tesseract worker')
    expect(result.list('assist-ocr/core')).toEqual(['core-lstm.wasm.js', 'core-simd-lstm.wasm.js'])
    expect(result.read('assist-ocr/lang/kor.traineddata.gz')).toBe('ko')
    expect(result.read('assist-ocr/lang/eng.traineddata.gz')).toBe('en')
    expect(result.read('assist-ocr/lang/jpn.traineddata.gz')).toBe('ja')
  })

  it('fails the OCR build if the installed core provides no LSTM scripts', () => {
    const result = build('build:assist-ocr', {
      'features/assist/lib/ocr-worker.ts': 'self.postMessage("ocr ready")',
      'node_modules/tesseract.js/dist/worker.min.js': 'tesseract worker',
      'node_modules/tesseract.js-core/core-lstm.wasm': 'unused binary',
    })
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('-lstm.wasm.js')
  })
})
