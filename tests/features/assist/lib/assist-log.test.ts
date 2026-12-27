import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearLog, isVerbose, LOG_MAX, logEntries, logFile, plog, setVerbose } from '@/features/assist/lib/assist-log'

describe('the Assist log', () => {
  afterEach(() => { clearLog(); setVerbose(false); vi.restoreAllMocks() })

  it('keeps the last LOG_MAX entries in order', () => {
    for (let i = 0; i < LOG_MAX + 5; i++) plog('scene', i)
    const entries = logEntries()
    expect(entries).toHaveLength(LOG_MAX)
    expect(entries[0].data).toBe(5)
    expect(entries.at(-1)!.data).toBe(LOG_MAX + 4)
  })

  it('keeps frequent entries (the cursor) only while verbose', () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    plog('cursor', [1, 2], true)
    expect(logEntries()).toHaveLength(0)
    expect(info).not.toHaveBeenCalled()
    setVerbose(true)
    expect(isVerbose()).toBe(true)
    plog('cursor', [1, 2], true)
    expect(logEntries().map(entry => entry.kind)).toEqual(['cursor'])
    expect(info).toHaveBeenCalledWith('[assist] cursor', [1, 2])
  })

  it('exports the entries with the state given', () => {
    plog('room', { eventId: 901040 })
    const file = logFile({ status: 'running' }, Date.UTC(2026, 10, 4))
    expect(file).toMatchObject({ app: 'assist', exportedAt: '2026-11-04T00:00:00.000Z', state: { status: 'running' }, entries: [{ kind: 'room', data: { eventId: 901040 } }] })
  })
})
