function classifyApp(line) {
  const n = line.trim().toLowerCase();
  return /^(code|code - insiders|codex|goland64|rider64|clion64|datagrip64|windsurf|antigravity|sublime_text|notepad\+\+|windowsterminal|devenv|idea64|pycharm64|cursor|webstorm64)$/.test(
    n,
  )
    ? "编程"
    : /^(winword|excel|powerpnt|wps|et|wpp|onenote|acrord32|notepad|wordpad)$/.test(
          n,
        )
      ? "办公"
      : /^(cs2|valorant.*|league of legends|genshinimpact|dota2|minecraft.*|javaw-minecraft|csgo|overwatch|starrail|yuanshen|valorant-win64-shipping)$/.test(
            n,
          )
        ? "游戏"
        : /^(vlc|spotify|cloudmusic|qqmusic|kugou|potplayer.*|bilibili|music.ui|wmplayer|mpv|foobar2000)$/.test(
              n,
            )
          ? "娱乐"
          : /^(chrome|msedge|firefox|brave|vivaldi|opera|arc|explorer)$/.test(n)
            ? "浏览"
            : "未知";
}
function sensedState(activity, idle, locked) {
  if (locked || idle >= 600) return "离开";
  if (idle >= 120 && !["娱乐", "游戏"].includes(activity)) return "发呆";
  return activity;
}
module.exports = { classifyApp, sensedState };
