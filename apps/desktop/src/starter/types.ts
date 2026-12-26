import type { StarterRequest } from '../../../../scripts/launch-session.mjs'
export type { StarterRequest }

export interface StarterBridge {
  info(): Promise<{ networks: { name: string; address: string }[]; port: number }>
  launch(request: StarterRequest): Promise<{ error?: string; address?: string }>
  copy(): Promise<void>
}

declare global {
  interface Window {
    starter: StarterBridge
  }
}
