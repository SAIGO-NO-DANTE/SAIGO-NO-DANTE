import { afterEach, expect, it, vi } from 'vitest'

// The plugins only wrap the config for the build; the headers are the config's own.
vi.mock('@sentry/nextjs', () => ({ withSentryConfig: (config: unknown) => config }))
vi.mock('next-intl/plugin', () => ({ default: () => (config: unknown) => config }))

type HeaderRule = { source: string; headers: { key: string; value: string }[] }

async function csp(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  const { default: config } = await import('@/next.config')
  const rules = await (config as { headers: () => Promise<HeaderRule[]> }).headers()
  const header = rules.flatMap(rule => rule.headers).find(h => h.key === 'Content-Security-Policy')!
  return header.value.split('; ')
}

afterEach(() => vi.unstubAllEnvs())

it('limits external script sources to Cloudflare Analytics and Google ads', async () => {
  const directives = await csp({ NODE_ENV: 'production' })
  const sources = directives.find(d => d.startsWith('script-src '))!.split(/\s+/).slice(1)
  expect(sources.sort()).toEqual([
    "'self'", "'unsafe-inline'", "'wasm-unsafe-eval'",
    'https://static.cloudflareinsights.com',
    'https://pagead2.googlesyndication.com', 'https://*.googlesyndication.com',
    'https://*.doubleclick.net', 'https://*.googleadservices.com',
    'https://*.adtrafficquality.google', 'https://fundingchoicesmessages.google.com',
  ].sort())
})

it('the self-hosted server upgrades insecure requests, local http does not', async () => {
  expect(await csp({ SELF_HOSTED: '1' })).toContain('upgrade-insecure-requests')
  expect(await csp({ SELF_HOSTED: undefined })).not.toContain('upgrade-insecure-requests')
  // The old host's flag no longer counts.
  expect(await csp({ VERCEL: '1', SELF_HOSTED: undefined })).not.toContain('upgrade-insecure-requests')
})

it('no Vercel Analytics host is allowed', async () => {
  expect((await csp({})).join('; ')).not.toContain('vercel')
})

it('allows inline images without allowing fetches of data URLs', async () => {
  const directives = await csp({ NODE_ENV: 'production' })
  expect(directives.find(d => d.startsWith('img-src '))).toContain('data:')
  expect(directives.find(d => d.startsWith('connect-src '))).not.toContain('data:')
})

it('the Cloudflare Web Analytics beacon may load and report', async () => {
  const directives = await csp({})
  expect(directives.find(d => d.startsWith('script-src'))).toContain('https://static.cloudflareinsights.com')
  expect(directives.find(d => d.startsWith('connect-src'))).toContain('https://cloudflareinsights.com')
})

it('the AdSense code may load its scripts, frames, pictures and reports', async () => {
  const directives = await csp({})
  const directive = (name: string) => directives.find(d => d.startsWith(`${name} `)) ?? ''
  for (const host of ['https://pagead2.googlesyndication.com', 'https://*.googlesyndication.com', 'https://*.doubleclick.net', 'https://*.adtrafficquality.google', 'https://fundingchoicesmessages.google.com']) {
    expect(directive('script-src')).toContain(host)
  }
  for (const host of ['https://*.googlesyndication.com', 'https://*.doubleclick.net', 'https://*.adtrafficquality.google', 'https://www.google.com', 'https://fundingchoicesmessages.google.com']) {
    expect(directive('frame-src')).toContain(host)
  }
  expect(directive('img-src')).toContain('https:')
  for (const host of ['https://*.googlesyndication.com', 'https://*.doubleclick.net', 'https://*.adtrafficquality.google', 'https://*.google.com']) {
    expect(directive('connect-src')).toContain(host)
  }
  // The rest of the policy stays as strict as before.
  expect(directives).toEqual(expect.arrayContaining(["object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]))
})
