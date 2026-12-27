import { copyFile, mkdir, readdir } from 'node:fs/promises'
import { build } from 'esbuild'

function bundleWorkers(outdir, names) {
  return build({
    entryPoints: names.map(name => `features/assist/lib/${name}.ts`),
    outdir,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: 'es2022',
    logLevel: 'info',
  })
}

async function buildScene() {
  const out = 'public/models/assist-scene'
  await bundleWorkers(out, ['scene-worker', 'frame-tape-worker'])

  for (const ext of ['mjs', 'wasm']) {
    const file = `ort-wasm-simd-threaded.asyncify.${ext}`
    await copyFile(`node_modules/onnxruntime-web/dist/${file}`, `${out}/${file}`)
  }
}

async function buildOcr() {
  const out = 'public/models/assist-ocr'
  await bundleWorkers(out, ['ocr-worker'])
  await copyFile('node_modules/tesseract.js/dist/worker.min.js', `${out}/tesseract-worker.min.js`)

  const core = 'node_modules/tesseract.js-core'
  const scripts = (await readdir(core)).filter(file => file.endsWith('-lstm.wasm.js'))
  if (!scripts.length) throw new Error(`No *-lstm.wasm.js scripts found in ${core}`)
  await mkdir(`${out}/core`, { recursive: true })
  for (const file of scripts) await copyFile(`${core}/${file}`, `${out}/core/${file}`)

  await mkdir(`${out}/lang`, { recursive: true })
  for (const lang of ['kor', 'eng', 'jpn']) {
    const file = `${lang}.traineddata.gz`
    await copyFile(`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${file}`, `${out}/lang/${file}`)
  }
}

const target = process.argv[2]
if (target === 'scene') await buildScene()
else if (target === 'ocr') await buildOcr()
else throw new Error('Usage: node scripts/vision/build-assist.mjs <scene|ocr>')
