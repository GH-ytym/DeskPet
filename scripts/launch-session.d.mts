import type { networkInterfaces } from 'node:os'

type Networks = ReturnType<typeof networkInterfaces>

export type StarterRequest =
  { mode: 'pair' } | { mode: 'host'; address: string } | { mode: 'join'; endpoint: string }

export interface LaunchPlan {
  address: string
  host?: string
  port?: number
  args: string[][]
  trusted?: boolean
}

export interface SessionOptions {
  exe: string
  cwd: string
  packaged: boolean
  env: NodeJS.ProcessEnv
  onExit: (error?: Error) => void
  onWarning?: (error: Error) => void
  signal?: AbortSignal
}

export function interfaces(networks: Networks): { name: string; address: string }[]
export function validPort(value?: string): number
export function starterPlan(
  req: StarterRequest,
  env: NodeJS.ProcessEnv,
  networks: Networks,
): LaunchPlan
export function startSession(plan: LaunchPlan, options: SessionOptions): Promise<{ stop(): void }>
