<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, nextTick } from "vue";
import Cat from "./Cat.vue";
const clip = navigator.clipboard;
const parcel = ref(false),
  carrying = ref(false),
  demo = ref(false);
let parcelTimer;
const api = window.desk,
  uid = () => crypto.randomUUID(),
  fresh = () => uid().replaceAll("-", "");
const day = (t = Date.now()) =>
  new Date(t - new Date(t).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
const clock = (t) => new Date(t).toTimeString().slice(0, 5);
const d = reactive<any>({
  name: "小林",
  url: "ws://127.0.0.1:8787",
  room: "",
  share: false,
  quiet: false,
  logs: [],
  items: [],
  notes: [],
  daily: "",
  last: "",
  allow: true,
});
const tab = ref("陪伴"),
  mini = ref(true),
  online = ref(false),
  status = ref("未配对"),
  other = ref<any>({}),
  mode = ref("自动"),
  auto = ref("未知"),
  want = ref(""),
  until = ref(0),
  now = ref(Date.now()),
  away = ref(false),
  guest = ref(false),
  notice = ref(""),
  ready = ref(false),
  date = ref(day()),
  text = ref(""),
  file = ref<any>(),
  when = ref("立即送"),
  time = ref(""),
  note = ref(""),
  due = ref(""),
  kind = ref("自己"),
  edit = ref(""),
  draft = ref(""),
  addr = ref(""),
  history = ref(false),
  progress = ref(0);
const modes = [
    "自动",
    "专注",
    "办公",
    "编程",
    "学习",
    "游戏",
    "娱乐",
    "浏览",
    "发呆",
    "离开",
  ],
  needs = ["安静陪伴", "想抱抱", "想聊天", "一起玩", "想休息"];
const state = computed(() => (mode.value === "自动" ? auto.value : mode.value)),
  busy = computed(
    () => d.quiet || sleeping.value || ["专注", "离开"].includes(state.value),
  ),
  working = (s) => ["专注", "办公", "编程", "学习"].includes(s);
const together = computed(
  () =>
    online.value &&
    d.share &&
    working(state.value) &&
    working(other.value.state),
);
const peer = computed(() => other.value.name || "隔壁"),
  match = computed(
    () =>
      online.value &&
      !busy.value &&
      d.allow &&
      until.value > now.value &&
      other.value.until > now.value,
  );
let start = 0,
  ws,
  toastTimer,
  reconnect,
  boot = Date.now(),
  cool = 0,
  session = "";
function toast(msg) {
  notice.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (notice.value = ""), 4800);
}
function log(msg, ms = 0) {
  d.logs.unshift({ msg, at: Date.now(), ms });
}
function save() {
  return api("store", JSON.stringify(d));
}
const arc = ref(false),
  popup = ref(""),
  motion = ref(""),
  sleeping = ref(false),
  roaming = ref(false),
  over = ref(false),
  hover = ref(false);
let grab,
  animationTimer,
  direction = -1,
  walk = 0;
function animate(name, ms = 1200) {
  clearTimeout(animationTimer);
  motion.value = name;
  animationTimer = setTimeout(() => (motion.value = ""), ms);
}
function rest() {
  if (arc.value) size(true);
  sleeping.value = !sleeping.value;
  roaming.value = false;
  animate(sleeping.value ? "curl" : "wake");
}
function stroll() {
  if (arc.value) size(true);
  sleeping.value = false;
  roaming.value = !roaming.value;
  walk = 0;
}
function touch() {
  if (arc.value) size(true);
  if (sleeping.value) rest();
  else animate("petting");
}
function begin(e) {
  if (e.button !== 0) return;
  grab = {
    x: e.clientX,
    y: e.clientY,
    down: e.screenX,
    top: e.screenY,
    moved: false,
  };
  e.currentTarget.setPointerCapture(e.pointerId);
}
function drag(e) {
  if (!grab || !(e.buttons & 1)) return;
  if (
    !grab.moved &&
    Math.hypot(e.screenX - grab.down, e.screenY - grab.top) < 5
  )
    return;
  grab.moved = true;
  roaming.value = false;
  clearTimeout(animationTimer);
  motion.value = "dragging";
  api("drag", grab.x, grab.y);
}
function land() {
  if (grab?.moved) animate("land", 480);
  else if (grab) touch();
  grab = null;
}
setInterval(async () => {
  if (
    !roaming.value ||
    over.value ||
    hover.value ||
    grab ||
    !mini.value ||
    arc.value ||
    chat.value ||
    popup.value ||
    parcel.value ||
    guest.value ||
    motion.value
  )
    return;
  if (walk++ % 126 >= 95) return;
  if (!(await api("step", direction))) direction *= -1;
}, 45);
const shortcuts = computed(() => [
  ...pages,
  ["主页", "主页", "M3 11L12 3L21 11V21H15V14H9V21H3Z"],
]);
function point(i) {
  const a = (i * Math.PI) / 12;
  return {
    right: 40 + 213 * Math.cos(a) + "px",
    bottom: 40 + 213 * Math.sin(a) + "px",
    animationDelay: i * 28 + "ms",
  };
}
function wheel() {
  if (arc.value || chat.value || popup.value) return size(true);
  arc.value = true;
  api("size", "arc");
}
function small(key) {
  if (key === "主页") return show("主页");
  if (key === "聊天") return openChat();
  if (key === "备忘") {
    chosen.value = day();
    compose();
  }
  mini.value = true;
  arc.value = chat.value = false;
  popup.value = key;
  notice.value = "";
  api("size", "popup");
}
function dropped(e) {
  over.value = false;
  const dt = e.dataTransfer;
  if (dt.files.length) {
    if (mini.value && !popup.value) {
      text.value = "";
      when.value = "立即送";
      time.value = "";
    }
    return pick(dt.files[0]);
  }
  const link = (dt.getData("text/uri-list") || dt.getData("text/plain"))
    .split(/\r?\n/)
    .find((s) => /^https?:\/\/\S+$/i.test(s.trim()));
  if (link) {
    file.value = null;
    when.value = "立即送";
    time.value = "";
    text.value = link.trim();
    offer();
  } else animate("shake");
}
function offer() {
  sleeping.value = false;
  animate("offer", 2500);
  if (mini.value) small("递送");
  else show("递送");
}
const petState = computed(() =>
  online.value && other.value.state && other.value.state !== "未共享"
    ? other.value.state
    : state.value,
);
const chat = ref(false),
  quick = ref(""),
  thread = ref(),
  input = ref();
const expanded = ref(false);
const pages = [
  ["聊天", "发消息", "M3 5h18v12H9l-6 4z M8 10h8"],
  [
    "递送",
    "文件与定时发送",
    "M3 7l9-4 9 4v11l-9 4-9-4z M3 7l9 4 9-4M12 11v11M8 5l9 4",
  ],
  ["陪伴", "双人互动", "M12 21 3 12C-2 4 8 0 12 7C16 0 26 4 21 12Z"],
  ["备忘", "待办与提醒", "M5 4h14v17H5z M9 3h6v3H9z M8 13l3 3 5-6"],
  ["回顾", "生活记录", "M3 6h18v15H3zM7 3v5M17 3v5M3 11h18M8 16h3"],
  [
    "配对",
    "配对与设置",
    "M9 8V6a4 4 0 0 1 8 0v4a4 4 0 0 1-4 4M15 16v2a4 4 0 0 1-8 0v-4a4 4 0 0 1 4-4",
  ],
];
function openChat(full = false) {
  arc.value = false;
  popup.value = "";
  mini.value = true;
  chat.value = true;
  expanded.value = full;
  api("size", full ? "chat" : "bar");
  nextTick(() => {
    input.value?.focus();
    if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
  });
}
function toggleChat() {
  if (chat.value) size(true);
  else openChat();
}
let pull = 0;
function lift(e) {
  pull = e.screenY;
  e.currentTarget.setPointerCapture(e.pointerId);
}
function release(e) {
  openChat(Math.abs(e.screenY - pull) < 6 ? !expanded.value : e.screenY < pull);
}
window.onPetCommand((cmd) => {
  if (cmd === "sleep") return rest();
  if (cmd === "roam") return stroll();
  if (cmd === "petting") return touch();
  if (cmd === "pet") size(true);
  else if (cmd === "chat") openChat();
  else if (cmd === "settings") small("配对");
  else show("主页");
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (chat.value && expanded.value) openChat();
    else size(true);
  }
});
function quickSend() {
  if (!d.room) return mini.value ? small("配对") : show("配对");
  if (!quick.value.trim()) return;
  queue({ body: quick.value.trim(), when: "立即送" });
  quick.value = "";
}
function size(v) {
  arc.value = false;
  popup.value = "";
  chat.value = false;
  mini.value = v;
  api("size", v ? true : "full", guest.value || parcel.value);
}
watch([guest, parcel], () => {
  if (mini.value && !chat.value && !popup.value && !arc.value) size(true);
});
function show(x) {
  notice.value = "";
  if (mini.value) size(false);
  tab.value = x;
  if (x === "聊天")
    nextTick(() => {
      if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
    });
}
function send(o) {
  if (ws?.readyState === 1) ws.send(JSON.stringify(o));
}
function signal() {
  send({
    type: "state",
    name: d.name,
    state: d.share ? state.value : "未共享",
    need: d.share ? want.value : "",
    until: busy.value || !d.allow ? 0 : until.value,
    away: away.value,
  });
}
watch(
  [
    state,
    want,
    until,
    away,
    () => d.share,
    () => d.quiet,
    () => d.allow,
    () => d.name,
  ],
  signal,
);
watch(together, (v) => {
  if (v) start = Date.now();
  else if (start) {
    log("共同专注", Date.now() - start);
    start = 0;
  }
});
watch(match, (v) => {
  if (v) {
    toast("刚好都有空，去隔壁坐坐吧");
    cool = Date.now() + 300000;
  }
});
watch(
  d,
  () => {
    if (ready.value) save().catch(() => toast("本地保存失败"));
  },
  { deep: true },
);
function act(msg) {
  if (!online.value) return toast("对方还没上线");
  send({ type: "act", msg });
  log(msg);
}
function visit() {
  if (!online.value) return toast("对方还没上线");
  away.value = !away.value;
  log(away.value ? "去隔壁串门" : "召回桌宠");
}
function clearPeer() {
  online.value = false;
  other.value = {};
  away.value = guest.value = false;
  session = "";
}
function connect() {
  clearTimeout(reconnect);
  if (ws) {
    ws.onclose = ws.onmessage = ws.onerror = ws.onopen = null;
    ws.close();
  }
  clearPeer();
  if (!d.room) return;
  status.value = "连接中";
  let socket;
  try {
    socket = ws = new WebSocket(d.url + "/" + d.room);
  } catch {
    status.value = "地址不可用";
    return;
  }
  socket.onclose = (e) => {
    clearPeer();
    status.value = e.code === 4002 ? "房间已满" : "断线重连中";
    reconnect = setTimeout(connect, 4000);
  };
  socket.onmessage = async (e) => {
    try {
      const a = JSON.parse(e.data);
      if (typeof a.connected === "boolean" && !a.type) {
        clearPeer();
        online.value = a.connected;
        status.value = a.connected ? "在线" : "等对方加入";
        if (a.connected) {
          session = uid();
          signal();
          flush();
        }
        return;
      }
      if (a.type === "match") {
        other.value.until = a.until;
        return;
      }
      if (a.type === "state") {
        a.until = other.value.until;
        if (a.away && !guest.value) {
          log("隔壁来串门");
          if (!busy.value) toast("有客人来啦");
        }
        guest.value = !!a.away;
        other.value = a;
        return;
      }
      if (a.type === "act") {
        if (a.msg === "送客") away.value = false;
        else if (!busy.value) {
          log("收到 · " + a.msg);
          toast(peer.value + " · " + a.msg);
        }
        return;
      }
      if (a.type === "ack") {
        const it = d.items.find((i) => i.mine && i.id === a.id);
        if (it && !it.ok) {
          it.ok = true;
          if (!it.op) log("成功递送" + (it.file ? "文件" : "留言"));
          progress.value = 0;
        }
        flush();
        return;
      }
      if (a.type !== "item" || typeof a.id !== "string") return;
      const prev = d.items.find((i) => i.id === a.id);
      if (!prev) {
        const it = {
          ...a,
          mine: false,
          at: Date.now(),
          shown: false,
          star: false,
          ok: true,
        };
        if (
          it.file &&
          (typeof it.file.data !== "string" || typeof it.file.name !== "string")
        )
          return;
        if (it.op === "note") {
          if (typeof it.n?.title !== "string" || typeof it.n?.id !== "string")
            return;
          const n = d.notes.find((x) => x.id === it.n.id && x.kind === "共同");
          if (!n || it.n.rev > n.rev) {
            if (n) Object.assign(n, it.n, { kind: "共同" });
            else d.notes.unshift({ ...it.n, kind: "共同" });
            if (it.n.done) log("共同完成 · " + it.n.title);
          }
        } else if (it.op === "ask") {
          d.notes.unshift({
            id: it.id,
            title: it.title,
            due: it.due,
            kind: "待接受",
            done: false,
          });
        }
        d.items.push(it);
        deliver();
      }
      await save();
      if (ws === socket) send({ type: "ack", id: a.id });
    } catch {
      toast("接收或保存失败，请检查连接");
    }
  };
}
function join(code) {
  let u;
  try {
    u = new URL(addr.value.trim());
  } catch {
    return toast("请检查服务地址");
  }
  if (
    !["ws:", "wss:"].includes(u.protocol) ||
    u.pathname !== "/" ||
    u.search ||
    u.hash ||
    !/^[a-f0-9]{32}$/.test(code)
  )
    return toast("请检查服务地址和 32 位邀请码");
  if (d.room && (d.room !== code || d.url !== u.origin))
    return toast("请先解除当前配对");
  d.url = u.origin;
  draft.value = d.room = code;
  connect();
}
function unpair() {
  if (!confirm("解除配对并清空本机的双人记录和待发项？个人备忘保留。")) return;
  d.items = [];
  d.notes = d.notes.filter((n) => n.kind === "自己");
  d.logs = [];
  draft.value = d.room = "";
  start = 0;
  connect();
  status.value = "未配对";
}
function flush() {
  if (!online.value) return;
  const it = d.items.find((i) => i.mine && !i.ok);
  if (!it || it.sent === session) return;
  it.sent = session;
  send({ ...it, type: "item" });
}
function queue(data) {
  d.items.push({ ...data, mine: true, id: uid(), at: Date.now(), ok: false });
  flush();
}
function deliver() {
  for (const i of d.items) {
    if (i.mine || i.shown || i.op) continue;
    const w = i.when;
    if (w === "下次启动" && boot <= i.at) continue;
    if (w === "定时送" && Date.parse(i.time) > Date.now()) continue;
    if (w === "双方在线" && !online.value) continue;
    if (w === "游戏结束" && state.value === "游戏") continue;
    if (w === "等 TA 休息" && working(state.value)) continue;
    if (busy.value && !["立即送", "放在桌上"].includes(w)) continue;
    i.shown = true;
    log("收到" + (i.file ? "文件" : "留言") + " · " + w);
    if (!busy.value && w !== "放在桌上") {
      parcel.value = true;
      clearTimeout(parcelTimer);
      parcelTimer = setTimeout(() => (parcel.value = false), 8000);
    }
    if (!busy.value && w !== "放在桌上")
      toast("隔壁的桌宠送来了" + (i.file ? "一份文件" : "一条留言"));
  }
}
async function pick(f) {
  if (!f) return;
  if (f.size > 4 * 1024 * 1024) {
    if (mini.value) small("递送");
    file.value = null;
    animate("shake");
    return toast("单文件上限 4 MB");
  }
  const reader = new FileReader();
  reader.onerror = () => {
    if (mini.value) small("递送");
    toast("读取失败，请重新选择");
  };
  reader.onload = () => {
    file.value = {
      name: f.name,
      data: String(reader.result).split(",")[1],
      size: f.size,
      mime: f.type,
    };
    offer();
  };
  reader.readAsDataURL(f);
}
function submit() {
  if (!d.room) return mini.value ? small("配对") : show("配对");
  if (!text.value.trim() && !file.value) return toast("写一句话或拖入文件");
  if (when.value === "定时送" && !time.value) return toast("请选择时间");
  carrying.value = true;
  setTimeout(() => (carrying.value = false), 3000);
  queue({
    body: text.value,
    file: file.value,
    when: when.value,
    time: time.value ? new Date(time.value).toISOString() : "",
  });
  text.value = "";
  file.value = null;
  when.value = "立即送";
  if (popup.value) size(true);
  if (!online.value) toast("待连接后发送");
}
function sync(n) {
  if (n.kind === "共同") {
    n.rev = (n.rev || 0) + 1;
    queue({ op: "note", n: { ...n } });
  }
}
function add() {
  if (!note.value.trim()) return;
  if (kind.value !== "自己" && !d.room) return toast("请先配对");
  if (kind.value === "提醒 TA") {
    if (!due.value) return toast("请选择时间");
    queue({
      op: "ask",
      title: note.value,
      due: new Date(due.value).toISOString(),
    });
    toast("已提出提醒");
  } else {
    const old = d.notes.find((n) => n.id === edit.value);
    const n = old || { id: uid(), kind: kind.value, done: false };
    n.title = note.value;
    n.due = due.value ? new Date(due.value).toISOString() : "";
    n.date = chosen.value;
    n.rang = false;
    if (!old) d.notes.unshift(n);
    sync(n);
  }
  edit.value = due.value = note.value = "";
  editing.value = false;
  if (popup.value) size(true);
}
function toggle(n) {
  n.done = !n.done;
  sync(n);
  if (n.done && n.kind === "共同") log("共同完成 · " + n.title);
}
function tick() {
  now.value = Date.now();
  deliver();
  if (ws && ws.bufferedAmount) progress.value = ws.bufferedAmount;
  if (busy.value) return;
  const n = d.notes.find(
    (n) =>
      n.kind === "自己" &&
      !n.rang &&
      !n.done &&
      n.due &&
      Date.parse(n.due) <= now.value,
  );
  if (n) {
    toast(n.title);
    n.rang = true;
  }
  if (d.daily && clock(now.value) === d.daily && d.last !== day()) {
    d.last = day();
    toast("到约好的休息时间啦");
  }
  if (
    d.allow &&
    online.value &&
    now.value > cool &&
    !working(state.value) &&
    ["娱乐", "浏览", "发呆"].includes(other.value.state) &&
    Math.random() < 0.01
  ) {
    toast(guest.value ? "两只桌宠碰了碰爪" : "要不要去隔壁坐坐？");
    cool = now.value + 600000;
  }
}
const shown = computed(() =>
  d.items.filter((i) => !i.op && (i.mine || i.shown)).reverse(),
);
watch([chat, () => shown.value.length], () =>
  nextTick(() => {
    if (thread.value) thread.value.scrollTop = thread.value.scrollHeight;
  }),
);
const chosen = ref(day()),
  editing = ref(false),
  scope = ref("当天"),
  query = ref("");
const months = computed(() => {
  const date = new Date(chosen.value + "T12:00:00");
  date.setDate(1);
  date.setDate(1 - ((date.getDay() + 6) % 7));
  return Array.from({ length: 42 }, () => {
    const key = day(date.getTime());
    date.setDate(date.getDate() + 1);
    return key;
  });
});
function month(n) {
  let x = new Date(chosen.value + "T12:00:00");
  x.setDate(1);
  x.setMonth(x.getMonth() + n);
  chosen.value = day(+x);
}
function noteDay(n) {
  return n.due ? day(Date.parse(n.due)) : n.date || day();
}
const liveNotes = computed(() => d.notes.filter((n) => !n.deleted));
const agenda = computed(() =>
  liveNotes.value
    .filter(
      (n) =>
        scope.value === "全部" ||
        noteDay(n) === chosen.value ||
        n.kind === "待接受",
    )
    .sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.due || "z").localeCompare(b.due || "z"),
    ),
);
function removeNote() {
  const n = d.notes.find((i) => i.id === edit.value);
  if (n) {
    n.deleted = true;
    sync(n);
  }
  edit.value = "";
  editing.value = false;
}
function compose(n = null) {
  edit.value = n?.id || "";
  kind.value = n?.kind || "自己";
  note.value = n?.title || "";
  due.value = n?.due
    ? day(Date.parse(n.due)) + "T" + clock(Date.parse(n.due))
    : "";
  if (n) chosen.value = noteDay(n);
  editing.value = true;
}
const deliveryTypes = [
  "立即送",
  "放在桌上",
  "等 TA 休息",
  "游戏结束",
  "定时送",
  "下次启动",
  "双方在线",
];
const entries = computed(() => d.logs.filter((i) => day(i.at) === date.value));
const shared = computed(() =>
  d.notes.filter((n) => !n.deleted && n.kind === "共同"),
);
const mins = computed(() =>
  Math.floor(entries.value.reduce((a, b) => a + b.ms, 0) / 60000),
);
onMounted(async () => {
  const r = await api("load");
  demo.value = r.demo || r.test;
  if (r.json) Object.assign(d, JSON.parse(r.json));
  for (const n of d.notes) n.date ||= day();
  if (demo.value)
    Object.assign(d, {
      name: r.id === "A" ? "小林" : "小周",
      url: "ws://127.0.0.1:18787",
      room: "a".repeat(32),
      share: true,
    });
  addr.value = d.url;
  draft.value = d.room;
  ready.value = true;
  if (d.room) connect();
  else tab.value = "配对";
  if (r.home) show("主页");
  if (r.test)
    window.check = {
      sleeping,
      roaming,
      rest,
      stroll,
      chosen,
      compose,
      size,
      show,
      parcel,
      disconnect: () => ws.close(),
      connect,
      until,
      match,
      d,
      online,
      mode,
      other,
      queue,
      visit,
      guest,
      away,
      when,
      text,
      submit,
      kind,
      note,
      add,
      tick,
      shown,
      tab,
      file,
    };
  setInterval(tick, 1000);
  setInterval(async () => (auto.value = await api("sense")), 3000);
  window.addEventListener("beforeunload", () => {
    if (start) {
      log("共同专注", Date.now() - start);
      save();
    }
  });
  window.addEventListener("paste", (e) => {
    if (e.clipboardData.files.length) pick(e.clipboardData.files[0]);
  });
});
</script>
<template>
  <main
    @dragover.prevent="over = true"
    @dragleave="
      (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) over = false;
      }
    "
    @drop.prevent="dropped"
    :class="{ mini, over }"
  >
    <template v-if="mini">
      <div class="orbit" v-if="arc" @click.self="size(true)">
        <button
          v-for="([k, label, path], i) in shortcuts"
          :key="k"
          :data-go="k"
          :title="label"
          :style="point(i)"
          @click="small(k)"
        >
          <svg viewBox="0 0 24 24"><path :d="path" /></svg>{{ k }}
        </button>
        <div class="moves">
          <button @click="touch">抚摸</button
          ><button @click="rest">{{ sleeping ? "唤醒" : "休眠" }}</button
          ><button @click="stroll">{{ roaming ? "停下" : "漫游" }}</button>
        </div>
      </div>
      <div v-if="popup" class="sheet">
        <div class="row">
          <b>{{ pages.find((x) => x[0] === popup)?.[1] }}</b><button
            @click="show('主页')"
          >
            主页 ↗
          </button>
        </div>
        <template v-if="popup === '递送'">
          <label class="upload"
            >{{ file?.name || "＋ 添加附件"
            }}<input hidden type="file" @change="pick($event.target.files[0])"
          /></label>
          <input maxlength="2000" v-model="text" placeholder="消息或链接" />
          <div class="row">
            <select v-model="when">
              <option v-for="x in deliveryTypes">{{ x }}</option></select
            ><button class="primary" @click="submit">确认发送</button>
          </div>
          <input
            v-if="when === '定时送'"
            type="datetime-local"
            v-model="time"
          />
          <button v-if="file" @click="file = null">移除附件</button>
        </template>
        <template v-if="popup === '陪伴'"
          ><h3>{{ online ? peer + " · " + other.state : status }}</h3>
          <button @click="visit">{{ away ? "召回" : "去串门" }}</button><button
            @click="act('送来一个拥抱')"
          >
            抱抱</button
          ><button @click="until = until > now ? 0 : Date.now() + 300000">
            {{ until > now ? "取消匹配" : "有空 5 分钟" }}
          </button></template
        >
        <template v-if="popup === '备忘'"
          ><input
            maxlength="150"
            placeholder="待办事项"
            v-model="note"
            @keyup.enter="add"
          /><input type="datetime-local" v-model="due" />
          <div class="row">
            <select v-model="kind">
              <option>自己</option>
              <option>共同</option>
              <option>提醒 TA</option></select
            ><button class="primary" @click="add">添加</button>
          </div></template
        >
        <template v-if="popup === '回顾'"
          ><input type="date" v-model="date" />
          <p v-if="!entries.length">暂无记录</p>
          <p v-for="e in entries.slice(0, 4)">
            {{ clock(e.at) }}　{{ e.msg }}
          </p></template
        >
        <template v-if="popup === '配对'"
          ><p>{{ status }}</p>
          <input
            v-model="addr"
            :disabled="!!d.room"
            placeholder="服务器地址"
          /><input
            v-model="draft"
            :readonly="!!d.room"
            placeholder="邀请码"
          /><template v-if="!d.room"
            ><button @click="join(fresh())">创建房间</button
            ><button @click="join(draft.trim())">加入</button></template
          ><template v-else
            ><button
              @click="
                clip.writeText(d.room);
                toast('已复制');
              "
            >
              复制邀请码</button
            ><button @click="d.quiet = !d.quiet">
              {{ d.quiet ? "关闭免打扰" : "免打扰" }}
            </button></template
          ></template
        >
        <p v-if="notice">{{ notice }}</p>
      </div>
      <div class="quick" v-if="chat" :class="{ compact: !expanded }">
        <button
          class="lift"
          :title="expanded ? '折叠记录' : '展开记录'"
          :aria-expanded="expanded"
          @pointerdown="lift"
          @pointerup="release"
          @click="
            (e) => {
              if (!e.detail) openChat(!expanded);
            }
          "
        >
          <svg width="16" height="9" viewBox="0 0 16 9">
            <path
              d="M2 7L8 2L14 7"
              stroke="currentColor"
              stroke-width="2"
              fill="none"
              stroke-linecap="round"
            />
          </svg>
        </button>
        <div v-if="expanded" class="row">
          <b class="contact"
            ><i :class="{ live: online }"></i>{{ d.room ? peer : "隔壁" }}</b
          ><span v-if="!online">{{ status }}</span>
          <button @click="show('主页')">主页</button>
        </div>
        <div v-if="expanded" ref="thread" class="thread">
          <p v-if="!d.room">
            <button @click="small('配对')">创建或加入房间</button>
          </p>

          <div
            v-for="i in shown.slice(0, 50).reverse()"
            :key="i.id"
            :class="{ mine: i.mine }"
            :title="day(i.at) + ' ' + clock(i.at)"
          >
            <span
              >{{ i.body
              }}<button
                v-if="i.file"
                @click="api('save', i.file.name, i.file.data)"
              >
                ↓ {{ i.file.name }}
              </button>
              <button
                v-if="/^https?:\/\/\S+$/i.test(i.body)"
                @click="api('link', i.body)"
              >
                打开
              </button></span
            >
            <small v-if="i.mine && !i.ok">待送达</small>
          </div>
        </div>
        <form class="row" @submit.prevent="quickSend">
          <button
            v-if="!expanded"
            type="button"
            class="toHome"
            title="主页"
            @click="show('主页')"
          >
            ⌂
          </button>
          <button type="button" title="文件与条件递送" @click="small('递送')">
            ＋</button
          ><input
            ref="input"
            v-model="quick"
            maxlength="2000"
            :placeholder="!d.room ? '先配对' : '发给 ' + peer"
            @keydown.enter="
              (e) => {
                if (e.isComposing) e.preventDefault();
              }
            "
          /><button
            class="primary"
            aria-label="发送"
            title="发送"
            :disabled="!!d.room && !quick.trim()"
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M12 20V4M5 11L12 4L19 11" />
            </svg>
          </button>
        </form>
      </div>
      <button
        class="bubble"
        :class="{ opened: chat || arc || popup }"
        :aria-expanded="!!(chat || arc || popup)"
        :title="chat || arc || popup ? '收起' : '快捷菜单'"
        @click="wheel"
      >
        <span></span>
      </button>
      <div
        class="pet"
        @pointerdown="begin"
        @pointermove="drag"
        @pointerup="land"
        @mouseenter="hover = true"
        @mouseleave="hover = false"
        @pointercancel="grab = null"
        @contextmenu.prevent="api('menu')"
      >
        <div class="friends">
          <Cat
            class="resident"
            :motion="motion"
            :class="[
              motion,
              {
                alerting: notice,
                walking: roaming && !hover && !arc && !popup && !chat,
                snooze: sleeping,
              },
            ]"
            :state="sleeping ? '离开' : petState"
            :carry="carrying"
            :pink="d.name === '小周'"
          /><Cat
            v-if="guest || parcel"
            guest
            :carry="parcel"
            :state="other.state"
            :pink="d.name !== '小周'"
            @click="small(parcel ? '递送' : '陪伴')"
          />
        </div></div
    ></template>
    <template v-else>
      <header>
        <button
          v-if="tab !== '主页'"
          class="back"
          title="返回主页"
          @click="show('主页')"
        >
          ‹
        </button>
        <strong>{{
          tab === "主页" ? "隔壁" : pages.find((x) => x[0] === tab)?.[1]
        }}</strong>
        <span
          v-if="notice"
          class="feedback"
          :title="notice"
          @click="notice = ''"
          >{{ notice }}</span><button
          class="close"
          title="返回桌宠"
          @click="size(true)"
        >
          ×
        </button>
      </header>
      <section class="home" v-if="tab === '主页'">
        <div class="banner">
          <div>
            <h2>{{ online ? peer : d.name }}</h2>
            <div class="contact">
              <i :class="{ live: online }"></i
              >{{ online ? other.state : status }}
            </div>
            <button v-if="!d.room" @click="show('配对')">
              连接另一台电脑 →
            </button>
            <button v-else @click="d.quiet = !d.quiet">
              {{ d.quiet ? "解除免打扰" : "免打扰" }}
            </button>
          </div>
          <Cat :state="petState" :pink="d.name === '小周'" />
        </div>
        <div class="tiles">
          <button
            v-for="([key, label, path], i) in pages"
            :key="key"
            @click="show(key)"
          >
            <svg
              viewBox="0 0 24 24"
              width="25"
              height="25"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path :d="path" />
            </svg>
            {{ label }}
          </button>
        </div>
      </section>
      <section v-if="tab === '聊天'" class="dialogPage">
        <div class="row">
          <b>{{ peer }}</b><span>{{ status }}</span>
        </div>
        <input v-model="query" placeholder="搜索聊天记录" />
        <div class="thread" ref="thread">
          <p v-if="!shown.length">暂无消息</p>
          <div
            v-for="i in shown
              .filter(
                (i) =>
                  (i.body || '').includes(query) ||
                  i.file?.name.includes(query),
              )
              .reverse()"
            :class="{ mine: i.mine }"
            :title="day(i.at) + ' ' + clock(i.at)"
          >
            <span
              >{{ i.body
              }}<button
                v-if="i.file"
                @click="api('save', i.file.name, i.file.data)"
              >
                ↓ {{ i.file.name }}</button
              ><button
                v-if="/^https?:\/\/\S+$/i.test(i.body)"
                @click="api('link', i.body)"
              >
                打开
              </button></span
            >
          </div>
        </div>
        <form class="row" @submit.prevent="quickSend">
          <button type="button" @click="show('递送')">＋</button
          ><input v-model="quick" maxlength="2000" placeholder="消息" /><button
            class="primary"
          >
            发送
          </button>
        </form>
      </section>
      <section class="together" v-if="tab === '陪伴'">
        <div class="scene">
          <small v-if="together">{{
            together
              ? "共同专注 · " + Math.floor((now - start) / 60000) + " 分钟"
              : ""
          }}</small>
          <div class="cats">
            <div>
              <Cat
                :carry="carrying"
                :state="petState"
                v-if="!away"
                :pink="d.name === '小周'"
              />
              <h3 v-else>串门中</h3>
              {{ d.name }} · {{ state }}
            </div>
            <div v-if="online && (guest || parcel)">
              <Cat
                :state="other.state"
                :key="String(guest || parcel)"
                :guest="guest || parcel"
                :carry="parcel"
                :pink="d.name !== '小周'"
                @click="act('摸摸头')"
              />{{ peer }} ·
              {{ parcel ? "递东西" : guest ? "来访中" : other.state }}
            </div>
            <div v-else-if="online">{{ peer }} · {{ other.state }}</div>
          </div>
        </div>
        <div class="row">
          <button class="primary" @click="show('聊天')">聊天</button
          ><button @click="visit">{{ away ? "召回" : "串门" }}</button
          ><button @click="act('送来一个拥抱')">抱抱</button
          ><button
            v-if="guest"
            @click="
              act('送客');
              guest = false;
            "
          >
            送客
          </button>
        </div>
        <article>
          <div class="row">
            <b>状态</b
            ><select v-model="mode">
              <option v-for="x in modes">{{ x }}</option></select
            ><label><input type="checkbox" v-model="d.quiet" />免打扰</label>
          </div>
          <label
            ><input
              type="checkbox"
              v-model="d.share"
            />共享活动类别和陪伴意愿</label
          >
          <div v-if="d.share">
            <button
              v-for="x in needs"
              :class="{ active: want === x }"
              @click="want = want === x ? '' : x"
            >
              {{ x }}
            </button>
          </div>
          <p v-if="other.need">{{ peer }} · {{ other.need }}</p>
        </article>
        <article>
          <b>{{
            match
              ? "刚好，你们都有空"
              : until > now
                ? "匹配中 · " + clock(until) + " 截止"
                : "空闲匹配"
          }}</b>

          <br /><button
            v-for="m in [5, 15]"
            @click="until = Date.now() + m * 60000"
          >
            有空 {{ m }} 分钟</button
          ><button v-if="until > now" @click="until = 0">取消</button>
        </article>
        <article v-if="shown.some((i) => !i.mine)">
          <b>桌上</b>
          <button
            v-for="i in shown.filter((i) => !i.mine).slice(0, 3)"
            @click="small('递送')"
          >
            {{ i.body || i.file?.name }}
          </button>
        </article>
      </section>
      <section class="shipping" v-if="tab === '递送'">
        <article>
          <label class="upload"
            ><strong>{{ file ? "✓" : "＋" }}</strong
            >{{ file ? file.name : "选择或拖入文件"
            }}<input
              hidden
              type="file"
              @change="
                pick($event.target.files[0]);
                $event.target.value = '';
              "
          /></label>
          <button v-if="file" @click="file = null">移除附件</button>
          <textarea
            maxlength="2000"
            v-model="text"
            placeholder="附言或链接"
            @keydown.ctrl.enter="submit"
          ></textarea>
          <div class="row">
            <b>送达</b
            ><select v-model="when">
              <option v-for="x in deliveryTypes">{{ x }}</option></select
            ><button class="primary" @click="submit">确认发送</button>
          </div>
          <input
            v-if="when === '定时送'"
            type="datetime-local"
            v-model="time"
          />
        </article>
        <div class="row">
          <b>往来记录</b
          ><button @click="history = !history">
            {{ history ? "全部" : "只看收藏" }}
          </button>
        </div>

        <article
          v-for="i in shown.filter((i) => !history || i.star)"
          :key="i.id"
        >
          <small
            >{{ i.mine ? "我" : peer + " 的桌宠" }} · {{ day(i.at) }}
            {{ clock(i.at) }} · {{ i.when }}</small
          >
          <p v-if="i.body">{{ i.body }}</p>
          <button
            v-if="/^https?:\/\/\S+$/i.test(i.body)"
            @click="api('link', i.body)"
          >
            打开链接
          </button>
          <template v-if="i.file"
            ><img
              v-if="/^image\/(png|jpeg|gif|webp)$/.test(i.file.mime)"
              :src="'data:' + i.file.mime + ';base64,' + i.file.data"
            /><button @click="api('save', i.file.name, i.file.data)">
              保存 {{ i.file.name }}
            </button></template
          >
          <div class="row">
            <small v-if="i.mine">{{
              !i.mine
                ? "已收下"
                : i.ok
                  ? "已送达"
                  : online
                    ? "传输中 · " + progress + " B 待发"
                    : "等待连接"
            }}</small><button v-if="i.mine && !i.ok" @click="connect">
              重试</button
            ><button @click="i.star = !i.star">{{ i.star ? "★" : "☆" }}</button>
          </div>
        </article>
      </section>
      <section class="calendar" v-if="tab === '备忘'">
        <article v-if="editing">
          <div class="row">
            <b>{{ edit ? "编辑事项" : "新建事项" }}</b><button
              @click="
                editing = false;
                edit = '';
              "
            >
              取消
            </button>
          </div>
          <input v-model="note" maxlength="150" placeholder="事项名称" />
          <div class="row">
            <button
              v-for="k in ['自己', '共同', '提醒 TA']"
              :disabled="!!edit && k !== kind"
              :class="{ active: k === kind }"
              @click="kind = k"
            >
              {{ k }}
            </button>
          </div>
          <label
            >日期<input
              type="date"
              v-model="chosen"
              @change="due = due && chosen ? chosen + 'T' + due.slice(11) : ''"
          /></label>
          <label
            >{{ kind === "共同" ? "计划时间" : "提醒时间"
            }}<input
              type="time"
              :value="due.slice(11)"
              @change="
                due = $event.target.value
                  ? chosen + 'T' + $event.target.value
                  : ''
              "
          /></label>
          <div class="row">
            <button v-if="edit" @click="removeNote">删除</button
            ><button
              class="primary"
              @click="add"
              :disabled="!chosen || !note.trim()"
            >
              保存
            </button>
          </div>
        </article>
        <template v-else>
          <article class="month">
            <div class="row">
              <b
                >{{ chosen.slice(0, 4) }} 年
                {{ Number(chosen.slice(5, 7)) }} 月</b
              >
              <div>
                <button @click="month(-1)">‹</button
                ><button
                  @click="
                    chosen = day();
                    scope = '当天';
                  "
                >
                  今天</button
                ><button @click="month(1)">›</button>
              </div>
            </div>
            <div class="grid">
              <span v-for="x in '一二三四五六日'">{{ x }}</span>
              <button
                v-for="k in months"
                :key="k"
                :class="{
                  muted: k.slice(0, 7) !== chosen.slice(0, 7),
                  today: k === day(),
                  selected: k === chosen,
                }"
                @click="
                  chosen = k;
                  scope = '当天';
                "
              >
                {{ Number(k.slice(-2))
                }}<i
                  v-if="liveNotes.some((n) => noteDay(n) === k && !n.done)"
                ></i>
              </button>
            </div>
          </article>
          <div class="row">
            <b>{{
              scope === "全部"
                ? "全部事项"
                : chosen.slice(5).replace("-", " 月 ") + " 日"
            }}</b><button @click="scope = scope === '全部' ? '当天' : '全部'">
              {{ scope === "全部" ? "当天" : "全部" }}</button
            ><button class="primary" @click="compose()">＋ 新建</button>
          </div>
          <p v-if="!agenda.length" class="empty">暂无安排</p>
          <div v-for="n in agenda" :key="n.id" class="task">
            <template v-if="n.kind === '待接受'"
              ><b>{{ n.title }} · {{ new Date(n.due).toLocaleString() }}</b
              ><button @click="n.kind = '自己'">接受</button
              ><button @click="n.deleted = true">婉拒</button></template
            >
            <template v-else
              ><button
                class="check"
                @click="toggle(n)"
                :aria-label="n.done ? '恢复' : '完成'"
              >
                {{ n.done ? "✓" : "" }}
              </button>
              <button
                class="name"
                :class="{ done: n.done }"
                @click="compose(n)"
              >
                {{ n.title }}</button><span v-if="n.kind === '共同'">共同</span>
              <time
                >{{ scope === "全部" ? noteDay(n).slice(5) : "" }}
                {{ n.due ? clock(Date.parse(n.due)) : "" }}</time
              ></template
            >
            <button
              v-if="n.kind !== '共同' && !n.done"
              title="10 分钟后提醒"
              @click="
                n.kind = '自己';
                n.rang = false;
                n.due = new Date(Date.now() + 600000).toISOString();
              "
            >
              +10分
            </button>
          </div>
        </template>
      </section>
      <section class="recap" v-if="tab === '回顾'">
        <div class="row">
          <input type="date" v-model="date" /><button @click="date = day()">
            今天
          </button>
        </div>
        <div class="stats">
          <div>
            <strong>{{ mins }}</strong>专注分钟
          </div>
          <div>
            <strong>{{
              entries.filter((i) => i.msg.includes("来串门")).length
            }}</strong>来访
          </div>
          <div>
            <strong>{{
              entries.filter((i) => /成功递送|收到文件|收到留言/.test(i.msg))
                .length
            }}</strong>分享
          </div>
          <div>
            <strong>{{
              entries.filter((i) => i.msg.startsWith("共同完成")).length
            }}</strong>完成
          </div>
        </div>
        <article>
          <b>当天足迹</b>
          <p class="empty" v-if="!entries.length">暂无记录</p>
          <div v-for="l in entries" class="event">
            <time>{{ clock(l.at) }}</time>{{ l.msg }}
            {{ l.ms ? Math.round(l.ms / 1000) + " 秒" : "" }}
          </div>
        </article>
      </section>
      <section class="settings" v-if="tab === '配对'">
        <article>
          <div class="row">
            <b>连接状态</b><span>{{ status }}</span>
          </div>
          <b>我的昵称</b><input v-model="d.name" maxlength="12" />
        </article>
        <article>
          <b>服务器地址</b><input v-model="addr" :disabled="!!d.room" />
          <b>双人邀请码</b
          ><input v-model="draft" :readonly="!!d.room" placeholder="邀请码" />
          <template v-if="!d.room"
            ><button class="primary" @click="join(fresh())">创建房间</button
            ><button @click="join(draft.trim())">加入房间</button></template
          >
          <template v-else
            ><button
              @click="
                clip.writeText(d.room);
                toast('已复制邀请码');
              "
            >
              复制邀请码</button
            ><button v-if="!demo" @click="unpair">解除配对</button></template
          >
        </article>
        <article>
          <b>桌宠动作</b>
          <div class="row">
            <button @click="touch">抚摸</button
            ><button @click="rest">{{ sleeping ? "唤醒" : "休眠" }}</button
            ><button @click="stroll">
              {{ roaming ? "停止漫游" : "开始漫游" }}
            </button>
          </div>
        </article>
        <article>
          <b>互动提醒</b>
          <p>
            <label
              ><input
                type="checkbox"
                v-model="d.allow"
              />允许空闲匹配与随机问候</label
            >
          </p>
          每天提醒休息 <input type="time" v-model="d.daily" /><button
            @click="d.daily = ''"
          >
            关闭定时
          </button>
        </article>
      </section>
    </template>
  </main>
</template>
