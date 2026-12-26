// Labels are presentation only. Keep the existing profile key for locks and
// storage. A/B identify the two windows, not the side negotiated by the server.
export function profileGuide(profile: string, endpoint: string) {
  if (profile === 'a' || /^remote-[a-f0-9]{16}-a$/.test(profile))
    return {
      label: '双开 · A 窗',
      hint: '在这里生成邀请码，复制到 B 窗。',
      joinFirst: false,
      defaultName: '小雨',
    }
  if (profile === 'b' || /^remote-[a-f0-9]{16}-b$/.test(profile))
    return {
      label: '双开 · B 窗',
      hint: '粘贴 A 窗生成的 8 位邀请码。',
      joinFirst: true,
      defaultName: '阿禾',
    }
  if (profile === 'lan-host')
    return {
      label: '私网主机',
      hint: '生成邀请码，发给已连接主机的伙伴。',
      joinFirst: false,
      defaultName: '小雨',
    }
  if (/^join-[a-f0-9]{16}$/.test(profile) && endpoint.startsWith('ws:'))
    return {
      label: '私网加入端',
      hint: '请输入主机发来的 8 位邀请码。',
      joinFirst: true,
      defaultName: '阿禾',
    }
  // Both WSS clients use Join. Neither is necessarily the inviter.
  return {
    label: endpoint.startsWith('wss:') ? '加密中继' : '个人档案',
    hint: '一人生成邀请码，另一人输入 8 位码。',
    joinFirst: false,
    defaultName: '小伙伴',
  }
}
