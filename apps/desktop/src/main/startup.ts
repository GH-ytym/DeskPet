import type { MessageBoxOptions } from 'electron'
import { dirname, join } from 'node:path'

// Explorer launches have no endpoint and no seat. A managed client must never
// start another launcher, including when a single-user client has no profile.
export function needsStarter(
  packaged: boolean,
  platform: NodeJS.Platform,
  args: string[],
  env: NodeJS.ProcessEnv,
) {
  return (
    packaged &&
    platform === 'win32' &&
    !env.DESKPET_SERVER &&
    !env.DESKPET_MANAGED_PROFILE &&
    !args.some((arg) => /^--(?:profile|position|server|trusted-lan)(?:=|$)/.test(arg))
  )
}

const starters = ['Trial.cmd', 'Host.cmd', 'Join.cmd']

export async function chooseStarter(
  executable: string,
  ask: (options: MessageBoxOptions) => Promise<{ response: number }>,
  open: (path: string) => Promise<string>,
) {
  const { response } = await ask({
    type: 'question',
    title: '咫尺 · Within Reach',
    message: '想怎么和线团见面？',
    detail: [
      '本机双开：在这台电脑体验两个人的桌面。',
      '创建主机：在可信私网里邀请另一台电脑。',
      '加入：输入对方的主机地址或团队的 WSS 地址。',
      '',
      '请保留随后打开的控制台，结束时从托盘退出。',
    ].join('\n'),
    buttons: ['本机双开', '创建主机', '加入', '取消'],
    defaultId: 0,
    cancelId: 3,
  })
  const file = starters[response]
  if (!file) return
  // Open only the bundled entry point, never a shell string or a path from argv.
  if (await open(join(dirname(executable), file))) throw Error(file)
}
