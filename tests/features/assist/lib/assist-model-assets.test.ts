import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STORAGE_BASE } from '@/lib/constants/game'
import { ASSIST_MODEL_VERSION, ASSIST_RUNTIME_ROOT, ASSIST_RUNTIME_VERSION, assistModelRoot, assistRuntimeDataRoot, ortWasmPaths } from '@/features/assist/lib/model-assets'
import { assistModelFiles, assistModelVersion, assistRuntimeFiles } from '@/scripts/vision/assist-model-files'

const root = resolve(__dirname, '../../../..')
const text = (file: string) => readFileSync(resolve(root, file), 'utf8')

describe('where the recognition models are read', () => {
  it('a deployed site reads the Storage copy of exactly these model files', () => {
    // A model changed without `npm run upload:assist-models` keeps the old version here and fails.
    expect(ASSIST_MODEL_VERSION).toBe(assistModelVersion())
    expect(assistModelRoot('saigo-no-dante.com')).toBe(`${STORAGE_BASE}/models/${ASSIST_MODEL_VERSION}`)
    expect(assistModelFiles()).toEqual(expect.arrayContaining(['assist-scene/scene.onnx', 'assist-ocr/paddle/det.onnx', 'assist-ocr/paddle/ja/dict.json']))
  })

  it('a local dev server reads public/models', () => {
    expect(assistModelRoot('localhost')).toBe('/models')
    expect(assistModelRoot('127.0.0.1')).toBe('/models')
  })
})

describe('runtimes are served by the site itself', () => {
  it('the workers read ONNX Runtime and Tesseract from this origin, never from a CDN', () => {
    // A cross-origin script was blocked by CSP in some browsers (2026-10-16, OCR never started); 'self' always loads.
    expect(ASSIST_RUNTIME_ROOT).toBe('/models')
    for (const worker of ['features/assist/lib/ocr-worker.ts', 'features/assist/lib/scene-worker.ts', 'features/assist/lib/model-assets.ts']) expect(text(worker)).not.toMatch(/jsdelivr|unpkg/)
    const ocr = text('features/assist/lib/ocr-worker.ts')
    expect(ocr).toMatch(/corePath: `\$\{ROOT\}\/core`/)
    expect(ocr).toMatch(/langPath: `\$\{DATA_ROOT\}\/assist-ocr\/lang`/)
  })

  it('deployment excludes models and runtime data but keeps the scripts', () => {
    const removed = text('.github/workflows/deploy-build.yml').split('\n').find(row => row.includes('find "$S/public/models"'))!
    for (const pattern of ["'*.onnx'", "'*.json'", "'*.wasm'", "'*.traineddata.gz'"]) expect(removed).toContain(pattern)
    expect(removed).not.toMatch(/\.mjs|\.js'/)
  })

  it('the CSP adds no CDN for scripts', () => {
    expect(text('next.config.ts')).not.toMatch(/jsdelivr/)
  })
})

describe('runtime data files come from Storage, runtime scripts stay on this origin', () => {
  it('a deployed site reads .wasm and language data from Storage, a local dev server from public/models', () => {
    expect(ASSIST_RUNTIME_VERSION).toMatch(/^[0-9a-f]{12}$/)
    expect(assistRuntimeDataRoot('saigo-no-dante.com')).toBe(`${STORAGE_BASE}/runtime/${ASSIST_RUNTIME_VERSION}`)
    expect(assistRuntimeDataRoot('localhost')).toBe('/models')
  })

  it('ONNX Runtime keeps its .mjs script same-origin and loads only the .wasm from Storage', () => {
    const prod = ortWasmPaths('saigo-no-dante.com')
    expect(prod.mjs).toBe(`${ASSIST_RUNTIME_ROOT}/assist-scene/ort-wasm-simd-threaded.asyncify.mjs`)
    expect(prod.wasm).toBe(`${STORAGE_BASE}/runtime/${ASSIST_RUNTIME_VERSION}/assist-scene/ort-wasm-simd-threaded.asyncify.wasm`)
    expect(ortWasmPaths('localhost').wasm).toBe('/models/assist-scene/ort-wasm-simd-threaded.asyncify.wasm')
  })

  it('the scene and OCR workers use the shared ONNX paths', () => {
    expect(text('features/assist/lib/scene-worker.ts')).toMatch(/wasmPaths = ortWasmPaths\(/)
    expect(text('features/assist/lib/ocr-worker.ts')).toMatch(/wasmPaths = ortWasmPaths\(/)
  })

  it('the upload sends only non-script runtime files', () => {
    const runtime = assistRuntimeFiles()
    // public/models/**/*.wasm is a build copy (empty before the build), so only the filter is checked.
    for (const file of runtime) expect(file).toMatch(/\.(wasm|traineddata\.gz)$/)
  })
})
