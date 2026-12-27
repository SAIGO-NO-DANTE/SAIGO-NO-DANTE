/** A maintenance window as the proxy sees it (Supabase row subset). */
export type MaintenanceEntry = {
  path: string
  message: string
  reason: string
  starts_at: string | null
  ends_at: string | null
}

export type MaintenanceRow = MaintenanceEntry & {
  id: number
  label: string
  is_active: boolean
  created_at: string
  updated_at: string
}

export type MaintenanceStatus = 'off' | 'scheduled' | 'live' | 'ended'
type MaintenanceWindow = Pick<MaintenanceEntry, 'starts_at' | 'ends_at'>

function windowStatus(row: MaintenanceWindow, now: Date) {
  if (row.ends_at && new Date(row.ends_at) <= now) return 'ended'
  if (row.starts_at && new Date(row.starts_at) > now) return 'scheduled'
  return 'live'
}

/** The proxy receives only enabled rows. The admin page also shows disabled ones. */
export function isMaintenanceOpen(entry: MaintenanceWindow, now: Date): boolean {
  return windowStatus(entry, now) === 'live'
}

export function maintenanceStatus(row: MaintenanceWindow & { is_active: boolean }, now: Date): MaintenanceStatus {
  return row.is_active ? windowStatus(row, now) : 'off'
}
