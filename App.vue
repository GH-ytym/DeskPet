<script setup lang="ts">
import { ref, reactive, computed, watch, onMounted, nextTick } from "vue";
import { classify, topics, diary } from "./companion.mjs";
import { album } from "./album.mjs";
import catsPhoto from "./visit.png";
import { useDuet } from "./duet";
import Cat from "./Cat.vue";
import Cottage from "./Cottage.vue";
const clip = navigator.clipboard;
const parcel = ref(false),
  carrying = ref(false),
  demo = ref(false);
let parcelTimer, carryTimer;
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
  device: fresh(),
  pet: { id: uid(), name: "栗子", coat: "#aaa2ed", wear: "铃铛" },
  partner: null,
  visits: false,
  url: "wss://124.220.23.245/gebi",
  room: "",
  share: false,
  quiet: false,
  logs: [],
  items: [],
  notes: [],
  daily: "",
  last: "",
  allow: true,
  cloud: false,
  lively: true,
  skips: 0,
});
const visible = ref(true);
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
const linked = ref(false);
// Keep the on-wire idle category understood by pre-update peers.
const stageIdle = computed(() => linked.value || liveDemo.value);
const liveDemo = ref(false);
const sensorReady = ref(false),
  locked = ref(false);
const state = computed(() =>
    locked.value ? "离开" : stageIdle.value ? "浏览" : mode.value === "自动" ? auto.value : mode.value,
  ),
  busy = computed(
    () => d.quiet || sleeping.value || ["专注", "离开"].includes(state.value),
  ),
  working = (s) => ["专注", "办公", "编程", "学习"].includes(s);
const together = computed(
  () =>
    online.value &&
    d.share &&
    !sleeping.value &&
    working(state.value) &&
    working(other.value.state),
);
const peer = computed(() => other.value.name || d.partner?.owner || "隔壁"),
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
const destination = ref(""),
  exiting = ref(false),
  receipt = ref("");
let resizeTimer, receiptTimer, cancelFold;
function cancelExit() {
  cancelFold?.();
  cancelFold = undefined;
  clearTimeout(resizeTimer);
  exiting.value = false;
}
const bare = computed(
  () => mini.value && !arc.value && !chat.value && !popup.value,
);
const quickTools = ref(false),
  holding = ref(false);
let hoverTimer, pressTimer;
const reading = computed(() =>
  mini.value ? chat.value && expanded.value : tab.value === "聊天",
);
const unread = computed(() => d.items.some((i) => i.unread));
function readMail() {
  parcel.value = false;
  for (const i of d.items) if (i.unread) delete i.unread;
}

function approach() {
  hover.value = true;
}
function holdTools() {
  clearTimeout(hoverTimer);
}
function leaveTools() {
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => (quickTools.value = false), 220);
}
function hideTools() {
  // Expanding the transparent window can swallow the end of a long press.
  if (grab?.held) cancelGrab();
  clearTimeout(hoverTimer);
  quickTools.value = false;
}

const showHint = computed(() => bare.value && !!notice.value);
const company = computed(
  () =>
    guest.value &&
    !busy.value &&
    !working(state.value) &&
    state.value !== "游戏",
);
function resize(mode, delay = 0) {
  cancelExit();
  const apply = async () => {
    rightSide.value = !!(await api("size", mode, sideWidth.value));
  };
  if (delay) resizeTimer = setTimeout(apply, delay);
  else apply();
}
function followHint() {
  const to = destination.value;
  notice.value = "";
  if (to === "聊天") openChat(true);
  else if (to === "陪伴") small(to);
  else if (to) show(to);
}
function toast(msg, to = "") {
  hideTools();
  destination.value = to;
  notice.value = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (notice.value = ""), 4800);
}
function log(msg, ms = 0) {
  d.logs.unshift({ msg, at: Date.now(), ms });
}
function save() {
  if (previous) {
    const { mode: discard, ...prefs } = previous;
    return api("store", JSON.stringify({ ...d, ...prefs }));
  }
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
const sequence = ref(0);
function animate(name, ms = 1200) {
  sequence.value++;
  clearTimeout(animationTimer);
  motion.value = name;
  animationTimer = setTimeout(() => (motion.value = ""), ms);
}
function trick(name) {
  size(true);
  sleeping.value = roaming.value = false;
  setTimeout(() => animate(name, name === "spin" ? 1580 : 3810), 260);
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
  resetRhythm();
  if (arc.value) size(true);
  if (sleeping.value) rest();
  else {
    animate("petting");
  }
}
const gestures = {
  wave: { label: "招手", reply: "挥手回应", motion: "wave" },
  pat: { label: "摸摸", reply: "摸回去", motion: "petting" },
  hug: { label: "抱抱", reply: "回抱", motion: "hug" },
};
const simpleState = (s: string) =>
  working(s)
    ? "忙碌"
    : ["游戏", "娱乐"].includes(s)
      ? "娱乐"
      : ["浏览", "发呆"].includes(s)
        ? "空闲"
        : s === "离开"
          ? "离开"
          : "在线";
type Gesture = keyof typeof gestures;
const replyKind = ref<Gesture | "">("");
const incoming = computed(() =>
  d.items.filter(
    (i) =>
      !i.mine &&
      i.op === "gesture" &&
      !i.shown &&
      Object.hasOwn(gestures, i.kind),
  ),
);
let batchTimer, replyTimer;
function clearReply() {
  clearTimeout(replyTimer);
  replyKind.value = "";
}
function sendGesture(kind: Gesture) {
  hideTools();
  if (!d.room) return show("配对");
  clearReply();
  resetRhythm();
  queue({
    op: "gesture",
    kind,
    target: online.value ? other.value.encounter : "",
  });
  if (!online.value) toast("已留下" + gestures[kind].label);
  log("送出 · " + gestures[kind].label);
  if (kind === "pat" && online.value) {
    lastTouch = Date.now();
    if (lastTouch - lastReceived <= 10000 && leader.value) mutual();
  }
  if (popup.value === "陪伴") size(true, !online.value);
  animate(kind === "hug" ? "hugSent" : gestures[kind].motion, 2400);
}
function touchPeer() {
  sendGesture("pat");
}
const canReceive = computed(
  () =>
    (mode.value !== "自动" || sensorReady.value) &&
    visible.value &&
    bare.value &&
    !busy.value &&
    !working(state.value) &&
    state.value !== "游戏" &&
    !quickTools.value &&
    !notice.value &&
    !over.value &&
    !absent.value &&
    !company.value &&
    !visitorCross.value &&
    !homeCross.value &&
    !carrying.value,
);
const ballHere = computed(
  () => motion.value === "yarn" && paired.value && playable.value,
);
async function passBall() {
  hideTools();
  await nextTick();
  if (!paired.value || !playable.value) return;
  send({ type: "act", msg: "ball" });
  animate("pounce", 1300);
  cool = Date.now() + 360000;
}
function catchBall() {
  if (!paired.value || !playable.value || grab) return;
  perform("yarn");
  if (!d.items.some((i) => i.op === "house" && i.kind === "yarn"))
    memory("yarn", "第一次接住了隔壁的毛线球");
}
let lastTap = 0;
function begin(e) {
  if (e.button !== 0) return;
  hideTools();
  holding.value = true;
  grab = {
    x: e.clientX,
    y: e.clientY,
    down: e.screenX,
    top: e.screenY,
    home: onMyCat(e),
    moved: false,
  };
  e.currentTarget.setPointerCapture(e.pointerId);
  clearTimeout(pressTimer);
  const wool = e.target.closest(".homeLane .wool");
  if (wool && ballHere.value) {
    grab.wool = wool;
    grab.matrix = wool.ownerSVGElement.getScreenCTM().inverse();
    grab.origin = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      grab.matrix,
    );
    wool.style.animationPlayState = "paused";
    clearTimeout(animationTimer);
    return;
  }
  if (bare.value)
    pressTimer = setTimeout(() => {
      if (!grab || grab.moved || !bare.value) return;
      grab.held = true;
      notice.value = "";
      quickTools.value = true;
    }, 480);
}
function drag(e) {
  if (!grab || !(e.buttons & 1)) return;
  if (grab.wool) {
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(
      grab.matrix,
    );
    const dx = Math.max(-22, Math.min(12, point.x - grab.origin.x));
    const dy = Math.max(-19, Math.min(3, point.y - grab.origin.y));
    grab.wool.style.translate = dx + "px " + dy + "px";
    return;
  }
  if (
    !grab.moved &&
    Math.hypot(e.screenX - grab.down, e.screenY - grab.top) < 5
  )
    return;
  if (grab.held) return;
  clearTimeout(pressTimer);
  grab.moved = true;
  roaming.value = false;
  clearTimeout(animationTimer);
  motion.value = "dragging";
  api("drag", grab.x, grab.y);
}
function land() {
  const tap =
    grab?.home &&
    !grab.held &&
    !grab.moved &&
    bare.value &&
    !sleeping.value &&
    !absent.value &&
    d.room &&
    !replyKind.value &&
    !["ticket", "yarn", "hug"].includes(motion.value);
  const double = tap && Date.now() - lastTap < 350;
  lastTap = tap && !double ? Date.now() : 0;
  clearTimeout(pressTimer);
  if (grab?.wool) {
    if (ballHere.value) passBall();
  } else if (grab?.moved) animate("land", 480);
  else if (grab && !grab.held) {
    if (double) sendGesture("wave");
    else if (motion.value === "ticket") acceptTicket();
    else touch();
  }
  grab = null;
  holding.value = false;
}
function cancelGrab() {
  clearTimeout(pressTimer);
  if (grab?.wool && motion.value === "yarn") animate("", 1);
  if (grab?.moved && motion.value === "dragging") animate("land", 480);
  grab = null;
  holding.value = false;
}
setInterval(async () => {
  if (
    !roaming.value ||
    !canRoam.value ||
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
  ...pages.slice(0, 4),
  ["主页", "猫窝", "M3 11L12 3L21 11V21H15V14H9V21H3Z"],
]);
function point(i) {
  const a = (i * Math.PI) / 8;
  return {
    right: 40 + 213 * Math.cos(a) + "px",
    bottom: 40 + 213 * Math.sin(a) + "px",
    animationDelay: i * 28 + "ms",
  };
}
const duoMenu = ref(false);
watch(arc, (open) => { if (!open) duoMenu.value = false; });
const duoChoices = [
  ["visit","去串门"],["hug","送抱抱"],["cuddle","碰爪"],["yarn","玩毛线球"],
  ["glow","追萤火虫"],["nap","依偎打盹"],["photo","送照片"],["album","回忆录"],
];
let choosing = false;
async function playFromMenu(action) {
  if (choosing) return;
  choosing = true;
  try {
    if (!bare.value) {
      size(true);
      await new Promise((resolve) => setTimeout(resolve, 470));
    }
    if (action !== "album" && action !== "reset" && action !== "pause") {
      for (let n=0; n<15 && online.value && !away.value &&
        (!paired.value || !playable.value || motion.value); n++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    await exhibition({action, timing:timing.value});
  } finally {
    choosing = false;
  }
}
function wheel() {
  if (arc.value || chat.value || popup.value) return size(true);
  notice.value = "";
  arc.value = true;
  resize("arc");
}
function small(key) {
  if (key === "主页") return show("主页");
  if (key === "聊天") return openChat(unread.value);
  if (key === "备忘") {
    kind.value = d.room ? "共同" : "自己";
    chosen.value = day();
    manualDate = false;
    compose();
  }
  mini.value = true;
  arc.value = chat.value = false;
  popup.value = key;
  notice.value = "";
  resize("popup");
  if (key === "备忘" || key === "递送")
    nextTick(() => {
      if (popup.value === key)
        document
          .querySelector<HTMLInputElement>(".sheet input[placeholder]")
          ?.focus();
    });
}
function onMyCat(e) {
  return mini.value && !away.value && !!e.target.closest?.(".homeLane");
}
function readAttachment(f: File) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reader.onabort = () => reject(new Error("读取失败"));
    reader.onload = () =>
      resolve({
        name: f.name,
        data: String(reader.result).split(",")[1],
        size: f.size,
        mime: f.type,
      });
    reader.readAsDataURL(f);
  });
}
function dispatchParcel(data) {
  sleeping.value = false;
  carrying.value = true;
  if (
    !absent.value &&
    !company.value &&
    !homeCross.value &&
    !visitorCross.value &&
    bare.value &&
    online.value &&
    !busy.value &&
    idleState(state.value) &&
    other.value.available
  ) {
    visit();
    returnTime = Date.now() + 6200;
  }
  clearTimeout(carryTimer);
  carryTimer = setTimeout(() => (carrying.value = false), 2950);
  queue(data);
}
async function dropped(e) {
  over.value = false;
  const dt = e.dataTransfer;
  const link = (dt.getData("text/uri-list") || dt.getData("text/plain"))
    .split(/\r?\n/)
    .find((s) => /^https?:\/\/\S+$/i.test(s.trim()));
  if (onMyCat(e)) {
    const room = d.room,
      files = Array.from<File>(dt.files);
    const refuse = (msg) => {
      animate("shake");
      toast(msg);
    };
    if (!room) return refuse("请先配对");
    if (!files.length && !link) return refuse("请拖入文件或网页链接");
    if (files.some((f) => f.size > 4 * 1024 * 1024))
      return refuse("单文件上限 4 MB");
    if (files.reduce((total, f) => total + f.size, 0) > 16 * 1024 * 1024)
      return refuse("单次最多 16 MB");
    try {
      const attachments = await Promise.all(files.map(readAttachment));
      if (room !== d.room) return refuse("配对已变更，未发送");
      if (attachments.length) {
        for (const attachment of attachments)
          dispatchParcel({ body: "", file: attachment, when: "立即送" });
      } else dispatchParcel({ body: link.trim(), when: "立即送" });
      if (!online.value) toast("已排队，上线后送达");
    } catch {
      refuse("读取失败，请重新拖入");
    }
    return;
  }
  if (dt.files.length) return pick(dt.files[0]);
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
const resident = computed(() => d.pet);
const portal = computed(
  () =>
    (bare.value ||
      (chat.value && !expanded.value && motion.value === "whisper")) &&
    !busy.value &&
    !company.value &&
    !homeCross.value &&
    !visitorCross.value &&
    !absent.value &&
    d.partner &&
    [
      "hug",
      "mail",
      "gift",
      "note",
      "photo",
      "whisper",
      "highfive",
      "stars",
      "yarn",
    ].includes(motion.value),
);
const rightSide = ref(false),
  homeCross = ref(""),
  visitorCross = ref("");
// Choose once, outside the render loop. Keep the same opening for the return.
const pathStyle = ref({});
function choosePath() {
  const angle = Math.floor(Math.random() * 17) - 8;
  const x = Math.round(Math.random() * 12) - 6;
  const y = Math.round(Math.random() * 8) - 4;
  const slant = Math.round(66 * Math.tan((angle * Math.PI) / 180));
  const [lift, pitch, lead] = [
    [4, 5, 0],
    [9, 10, -0.16],
    [12, 14, -0.29],
  ][Math.floor(Math.random() * 3)];
  pathStyle.value = {
    "--door-turn": angle + "deg",
    "--door-x": x + "px",
    "--door-y": y + "px",
    "--cut-top": -30 + x + slant + "px",
    "--cut-bottom": -30 + x - slant + "px",
    "--lift": -lift + "px",
    "--pitch": pitch + "deg",
    "--beat": lead + "s",
  };
}
function crossing(flag, phase, leavesWhenTrue) {
  let timeout;
  watch(
    flag,
    (active) => {
      clearTimeout(timeout);
      if (!mini.value) {
        phase.value = "";
        return;
      }
      if (active) choosePath();
      const leaving = active === leavesWhenTrue;
      phase.value = leaving ? "depart" : "arrive";
      timeout = setTimeout(() => (phase.value = ""), leaving ? 1360 : 1410);
    },
    { flush: "sync" },
  );
}
// Only hand over a cat after its departing lane has been removed. Never infer
// arrival from a matching delay on two independent window clocks.
const returning = ref(false),
  absent = computed(() => away.value || returning.value);
let trip = "",
  entered = false,
  returnTimer,
  departureTimer,
  releaseTimer,
  released = "";
function completeDeparture() {
  if (!away.value || entered) return;
  if (document.querySelector(".homeLane")) {
    departureTimer = setTimeout(completeDeparture, 40);
    return;
  }
  entered = true;
  signal();
}
function releaseVisitor(id: string) {
  if (!id || guest.value) return;
  if (document.querySelector(".visitorLane")) {
    releaseTimer = setTimeout(() => releaseVisitor(id), 40);
    return;
  }
  released = id;
  signal();
}
function backHome() {
  clearTimeout(returnTimer);
  returning.value = false;
  trip = "";
}
watch(
  away,
  (out) => {
    clearTimeout(departureTimer);
    if (out) {
      trip = uid();
      entered = false;
      nextTick(completeDeparture);
    } else {
      scene = "";
      returning.value = entered && online.value;
      entered = false;
      if (returning.value) returnTimer = setTimeout(backHome, 4200);
      else backHome();
    }
  },
  { flush: "sync" },
);
crossing(absent, homeCross, true);
crossing(company, visitorCross, false);
const sideWidth = computed(() =>
  company.value || visitorCross.value
    ? 324
    : homeCross.value || portal.value || absent.value
      ? 212
      : 132,
);
function enterGate() {
  if (parcel.value || motion.value === "mail") openChat(true);
  else if (motion.value === "hug") sendGesture("hug");
  else if (motion.value === "yarn") passBall();
  else if (motion.value === "whisper") openChat(true);
  else show("主页");
}
const leader = computed(() => d.partner && d.pet.id < d.partner.id);
let lastTouch = 0,
  lastReceived = 0,
  nextGrowth = 0,
  nextVisit = Date.now() + 90000,
  returnTime = 0;
function memory(kind, label, value = "") {
  if (!d.room) return show("配对");
  queue({
    op: "house",
    kind,
    label,
    value,
    author: d.name,
    created: Date.now(),
  });
  log(label);
}
function mutual() {
  lastTouch = lastReceived = 0;
  memory("match", "刚好，你也在想我");
  animate("petting", 2200);
}
const paused = ref(false);
let scene = "";
let previous;
function toggleBooth() {
  if (!linked.value) {
    previous = {
      share: d.share,
      visits: d.visits,
      allow: d.allow,
      lively: d.lively,
      mode: mode.value,
    };
    Object.assign(d, { share: true, visits: true, allow: true, lively: true });
    roaming.value = false;
    paused.value = false;
    size(true);
  }
  api("booth", !linked.value);
}
let autoVisit = false;
function socialTick(present = false) {
  const t = Date.now();
  if (
    returnTime &&
    (t >= returnTime ||
      (autoVisit && (!visitReady.value || !other.value.available)))
  ) {
    autoVisit = false;
    away.value = false;
    returnTime = 0;
  }
  if (together.value && leader.value && t >= nextGrowth) {
    memory("sun", "一起专注，窗台多了一束光");
    nextGrowth = t + 15 * 60000;
  }
  if (
    paused.value ||
    (fast.value && !present) ||
    t < nextVisit ||
    !visitReady.value ||
    !playable.value ||
    motion.value ||
    grab ||
    !other.value.visits ||
    busy.value ||
    working(state.value) ||
    !idleState(state.value) ||
    !other.value.available ||
    !leader.value ||
    guest.value ||
    away.value
  )
    return;
  autoVisit = true;
  away.value = true;
  returnTime = t + 12000;
  nextVisit = t + 30 * 60000;
}
const petState = computed(() =>
  online.value && other.value.state && other.value.state !== "未共享"
    ? other.value.state
    : d.partner
      ? "未知"
      : state.value,
);
const chat = ref(false),
  quick = ref(""),
  thread = ref(),
  input = ref();
const expanded = ref(false);
watch(reading, (v) => {
  if (v) readMail();
});
const pages = [
  ["聊天", "聊天", "M3 5h18v12H9l-6 4z M8 10h8"],
  [
    "递送",
    "文件与定时发送",
    "M3 7l9-4 9 4v11l-9 4-9-4z M3 7l9 4 9-4M12 11v11M8 5l9 4",
  ],
  ["陪伴", "双人互动", "M12 21 3 12C-2 4 8 0 12 7C16 0 26 4 21 12Z"],
  ["备忘", "我们的约定", "M5 4h14v17H5z M9 3h6v3H9z M8 13l3 3 5-6"],
  ["回顾", "猫窝回忆", "M3 6h18v15H3zM7 3v5M17 3v5M3 11h18M8 16h3"],
  [
    "配对",
    "配对与设置",
    "M9 8V6a4 4 0 0 1 8 0v4a4 4 0 0 1-4 4M15 16v2a4 4 0 0 1-8 0v-4a4 4 0 0 1 4-4",
  ],
];
function openChat(full = false) {
  const folding = chat.value && expanded.value && !full;
  notice.value = "";
  arc.value = false;
  popup.value = "";
  mini.value = true;
  chat.value = true;
  expanded.value = full;
  if (full) parcel.value = false;
  resize(full ? "chat" : "bar", folding ? 245 : 0);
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
  if (typeof cmd === "object") return exhibition(cmd);
  if (cmd === "suspended" || cmd === "resumed") {
    visible.value = cmd === "resumed";
    return;
  }
  if (cmd === "auto") return playFromMenu("auto");
  if (cmd === "together") {
    if (!arc.value) wheel();
    duoMenu.value = true;
    return;
  }
  if (cmd === "sleep") return rest();
  if (cmd === "roam") return stroll();
  if (cmd === "petting") return touch();
  if (cmd === "pet") size(true);
  else if (cmd === "chat") openChat();
  else if (cmd === "settings") show("配对");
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
  receipt.value = queue({ body: quick.value.trim(), when: "立即送" });
  clearTimeout(receiptTimer);
  receiptTimer = setTimeout(() => (receipt.value = ""), 2300);
  quick.value = "";
  if (mini.value && !expanded.value && online.value && !busy.value) {
    animate("whisper", 2400);
  }
}
function size(v, keepNotice = false) {
  const finish = () => {
    arc.value = chat.value = exiting.value = false;
    popup.value = "";
    mini.value = v;
    resize(
      v
        ? showHint.value
          ? "hint"
          : true
        : tab.value === "主页"
          ? "nest"
          : "full",
    );
  };
  hideTools();
  if (v && !keepNotice) notice.value = "";
  if (
    v &&
    !bare.value &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    if (exiting.value) return;
    exiting.value = true;
    clearTimeout(resizeTimer);
    const node = document.querySelector(
      mini.value ? ".sheet, .quick, .orbit" : "main",
    );
    const token = (resizeTimer = setTimeout(finish, 420));
    function done(event) {
      if (
        event.target !== node ||
        !["fold", "retract"].includes(event.animationName)
      )
        return;
      if (exiting.value && token === resizeTimer) finish();
    }
    node?.addEventListener("animationend", done);
    cancelFold = () => node?.removeEventListener("animationend", done);
  } else finish();
}
watch([bare, over, sleeping, away], hideTools);
const extraSpace = computed(() => showHint.value || quickTools.value);
watch([extraSpace, sideWidth], ([hint, width], [oldHint, oldWidth]) => {
  if (!bare.value || exiting.value) return;
  resize(
    hint ? "hint" : true,
    !hint && width < oldWidth ? 480 : !hint && oldHint ? 250 : 0,
  );
});
function show(x) {
  notice.value = "";
  const wasNest = tab.value === "主页";
  tab.value = x;
  if (mini.value || exiting.value) size(false);
  else if (wasNest !== (x === "主页")) resize(x === "主页" ? "nest" : "full");
  if (x === "聊天") parcel.value = false;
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
    encounter: session,
    name: d.name,
    pet: d.pet,
    visits: d.visits,
    companion: willing.value && playable.value,
    showBlock: stageIdle.value && d.share ? stageBlock.value : undefined,
    available: visitReady.value,
    state: d.share ? (sleeping.value ? "离开" : state.value) : "未共享",
    need: d.share ? want.value : "",
    until: busy.value || !visible.value || !d.allow ? 0 : until.value,
    away: away.value && entered,
    trip: entered ? trip : "",
    released,
    social:
      away.value &&
      d.share &&
      d.allow &&
      d.lively &&
      idleState(state.value) &&
      !busy.value,
    visitSign: visitSign.value,
    scene: away.value ? scene : "",
    autoVisit: away.value && autoVisit,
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
    () => JSON.stringify(d.pet),
    () => d.visits,
    () => d.lively,
    () => visible.value,
    sleeping,
  ],
  signal,
);
watch(together, (v) => {
  if (v) {
    start = Date.now();
    nextGrowth = start + 60000;
  } else if (start) {
    log("共同专注", Date.now() - start);
    start = 0;
  }
});
watch(match, (v) => {
  if (v) {
    if (playable.value && !motion.value)
      animate(paired.value ? "highfive" : "wave", 2700);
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
function visit(fromControl = false) {
  if (fromControl === true && !bare.value && online.value) {
    size(true);
    setTimeout(() => {
      if (online.value) visit();
    }, 310);
    return;
  }
  if (!online.value) return toast("对方还没上线");
  if (returning.value || (homeCross.value && !away.value)) return;
  autoVisit = false;
  away.value = !away.value;
  returnTime = away.value ? Date.now() + 15000 : 0;
  log(away.value ? "去隔壁串门" : "召回桌宠");
}
let awaiting;
function finishAI(result = null) {
  if (!awaiting) return;
  clearTimeout(awaiting.timer);
  const resolve = awaiting.resolve;
  awaiting = null;
  resolve(result);
}
function askAgent(input) {
  if (!cloud.value) return null;
  if (remoteAI.value && ws?.readyState === 1) {
    if (awaiting) return null;
    return new Promise<any>((resolve) => {
      const req = uid();
      awaiting = { req, resolve, timer: setTimeout(() => finishAI(), 8000) };
      send({ type: "agent", req, input });
    });
  }
  return hasKey.value
    ? api("agent", JSON.stringify(input)).catch(() => null)
    : null;
}
function clearPeer() {
  finishAI();
  remoteAI.value = false;
  autoVisit = false;
  returnTime = lastReceived = lastTouch = 0;
  online.value = false;
  other.value = {};
  away.value = guest.value = false;
  clearTimeout(releaseTimer);
  released = "";
  entered = false;
  backHome();
  session = "";
}
let watchdog;
function connect() {
  clearTimeout(watchdog);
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
  const guard = (ms) => {
    clearTimeout(watchdog);
    watchdog = setTimeout(() => {
      if (ws === socket) connect();
    }, ms);
  };
  guard(12000);
  socket.onopen = () => send({ type: "hello", device: d.device });
  socket.onclose = (e) => {
    if (ws !== socket) return;
    clearTimeout(watchdog);
    clearPeer();
    status.value = e.code === 4002 ? "房间已满" : "断线重连中";
    if (e.code === 4003) {
      status.value = "中转房间已满";
      return;
    }
    if (e.code === 4001) {
      status.value = "邀请码无效";
      return;
    }
    reconnect = setTimeout(connect, e.code === 4002 ? 15000 : 4000);
  };
  socket.onmessage = async (e) => {
    try {
      if (ws !== socket) return;
      guard(45000);
      const a = JSON.parse(e.data);
      if (a.type === "heartbeat") {
        if (online.value && stageIdle.value) signal();
        return;
      }
      if (a.type === "decision") {
        if (remoteAI.value && awaiting && a.req === awaiting.req)
          finishAI(a.result);
        return;
      }
      if (typeof a.connected === "boolean" && !a.type) {
        clearPeer();
        online.value = a.connected;
        remoteAI.value = d.url === "wss://124.220.23.245/gebi" && a.ai === true;
        if (
          remoteAI.value &&
          a.first === true &&
          !d.pet.custom &&
          d.pet.name === "橘子"
        )
          Object.assign(d.pet, { name: "栗子", coat: "#aaa2ed", wear: "铃铛" });
        status.value = a.connected
          ? "在线"
          : d.partner
            ? "对方离线"
            : "等对方加入";
        if (a.paired) {
          session = uid();
          signal();
          flush();
        }
        return;
      }
      if (a.type === "stored") {
        const it = d.items.find((i) => i.mine && i.id === a.id);
        if (it) it.stored = session;
        flush();
        return;
      }
      if (a.type === "full") {
        toast("暂存空间已满");
        return;
      }
      if (a.type === "match") {
        other.value.until = a.until;
        return;
      }
      if (a.type === "state") {
        if (
          a.pet &&
          typeof a.pet.id === "string" &&
          typeof a.pet.name === "string" &&
          /^#[0-9a-f]{6}$/i.test(a.pet.coat)
        ) {
          d.partner = {
            owner: String(a.name).slice(0, 12),
            id: a.pet.id,
            name: a.pet.name.slice(0, 10),
            coat: a.pet.coat,
            wear: a.pet.wear,
          };
        }
        a.until = other.value.until;
        if (a.away && !guest.value) {
          log("隔壁来串门");
        }
        const previousTrip = other.value.trip;
        guest.value = !!a.away;
        other.value = a;
        if (returning.value && a.released === trip) backHome();
        if (previousTrip && !a.away)
          nextTick(() => releaseVisitor(previousTrip));
        return;
      }
      if (a.type === "act") {
        if (a.msg === "showControl") {
          if (!linked.value) return;
          if (a.control === "reset")
            exhibition({ action: "reset", timing: timing.value }, true);
          if (a.control === "pause" && typeof a.paused === "boolean") {
            paused.value = a.paused;
            api("pauseStatus", paused.value);
            epoch++;
            armDemo();
          }
          return;
        }
        if (a.msg === "ball") return catchBall();
        if (a.msg === "play") {
          if (
            paired.value &&
            (!leader.value || (linked.value && a.manual === true)) &&
            playable.value &&
            !motion.value &&
            !grab &&
            (fast.value || Date.now() >= cool) &&
            joint.includes(a.action)
          )
            perform(a.action);
          return;
        }
        if (a.msg === "轻轻摸了你") {
          if (!busy.value) animate("petting");
          lastReceived = Date.now();
          if (lastTouch && lastReceived - lastTouch <= 10000 && leader.value)
            mutual();
        }
        if (!busy.value && a.msg === "送来一个拥抱") animate("hug", 4500);
        if (a.msg === "送客") away.value = false;
        else if (!busy.value) {
          log("收到 · " + a.msg);
          if (!["送来一个拥抱", "轻轻摸了你"].includes(a.msg))
            animate("wave", 2500);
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
          createdAtLocal:
            Number.isFinite(a.at) && a.at > 0 && a.at < Date.now() + 300000
              ? a.at
              : Date.now(),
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
        if (it.op === "gesture" && Object.hasOwn(gestures, it.kind)) {
          log("收到 · " + gestures[it.kind].label);
          if (
            it.kind === "pat" &&
            online.value &&
            session &&
            it.target === session
          ) {
            lastReceived = Date.now();
            if (lastReceived - lastTouch <= 10000 && leader.value) mutual();
          }
        } else if (it.op === "note") {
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
        if (it.op === "house") {
          log(it.label || "猫窝有新变化");
          if (
            !busy.value &&
            ["match", "note", "gift", "photo"].includes(it.kind)
          ) {
            animate(it.kind === "match" ? "petting" : it.kind, 3400);
          }
        }
        deliver();
      }
      await save();
      if (ws === socket) send({ type: "ack", id: a.id });
    } catch {
      toast("接收或保存失败，请检查连接");
    }
  };
}
const adapters = ref<any[]>([]),
  hostAddress = ref("");
async function hostLocal() {
  const ip = hostAddress.value;
  if (!ip || d.room) return;
  const room = fresh();
  if (!(await api("host", ip, room)))
    return toast("无法开房，请检查网卡和端口 8787");
  if (d.room) {
    api("stopLocal");
    return;
  }
  addr.value = "ws://" + ip + ":8787";
  d.hostIP = ip;
  join(room);
}
async function restoreConnection() {
  if (d.hostIP && !(await api("host", d.hostIP, d.room))) {
    status.value = "开房地址不可用";
    return;
  }
  connect();
}
function stopHost() {
  if (d.hostIP) {
    api("stopLocal");
    d.hostIP = "";
    addr.value = d.url = "wss://124.220.23.245/gebi";
  }
}
function join(code) {
  let u;
  try {
    if (/^wss?:\/\//i.test(code)) {
      const invite = new URL(code);
      code = invite.pathname.split("/").pop();
      invite.pathname = invite.pathname.slice(0, -code.length);
      if (invite.username || invite.password || invite.search || invite.hash)
        throw Error();
      u = invite;
      if (!confirm("加入 " + u.origin + u.pathname + " 的房间？")) return;
      draft.value = code;
    } else u = new URL(addr.value.trim());
  } catch {
    return toast("请检查服务地址");
  }
  if (
    !["ws:", "wss:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    !/^\/(gebi\/?)?$/.test(u.pathname) ||
    u.search ||
    u.hash ||
    !/^[a-f0-9]{32}$/.test(code)
  )
    return toast("请检查服务地址和 32 位邀请码");
  const endpoint = u.origin + u.pathname.replace(/\/$/, "");
  if (d.room && (d.room !== code || d.url !== endpoint))
    return toast("请先解除当前配对");
  if (!d.room && draft.value.trim() === code && !d.pet.custom)
    Object.assign(d.pet, { name: "橘子", coat: "#ffb477", wear: "围巾" });
  addr.value = d.url = endpoint;
  draft.value = d.room = code;
  connect();
}
function unpair() {
  if (linked.value && !demo.value) return toast("请先退出双机演示");
  if (!confirm("解除配对并清空本机的双人记录和待发项？个人备忘保留。")) return;
  if (ticket) {
    ticket = null;
    animate("", 1);
  }
  resetRhythm();
  quick.value = "";
  nextTicket = 0;
  d.cloud = false;
  lastResult.value = lastChoice.value = "";
  d.partner = null;
  clearReply();
  d.items = [];
  until.value = 0;
  want.value = "";
  d.notes = d.notes.filter((n) => n.kind === "自己");
  d.logs = [];
  stopHost();
  draft.value = d.room = "";
  start = 0;
  connect();
  status.value = "未配对";
}
function flush() {
  if (!session || ws?.readyState !== 1) return;
  const it = d.items.find((i) => i.mine && !i.ok && i.stored !== session);
  if (!it || (it.sent === session && Date.now() - it.lastTry < 10000)) return;
  it.sent = session;
  it.lastTry = Date.now();
  send({ ...it, type: "item" });
}
function queue(data) {
  const id = uid();
  d.items.push({ ...data, mine: true, id, at: Date.now(), ok: false });
  flush();
  return id;
}
function deliver() {
  for (const i of d.items) {
    if (i.mine || i.shown || i.op) continue;
    const w = i.when;
    if (w === "下次启动" && boot <= i.at) continue;
    if (
      ["游戏结束", "等 TA 休息"].includes(w) &&
      mode.value === "自动" &&
      !sensorReady.value
    )
      continue;
    if (w === "定时送" && Date.parse(i.time) > Date.now()) continue;
    if (w === "双方在线" && !online.value) continue;
    if (w === "游戏结束" && state.value === "游戏") continue;
    if (w === "等 TA 休息" && (working(state.value) || state.value === "游戏"))
      continue;
    if ((busy.value || !visible.value) && !["立即送", "放在桌上"].includes(w))
      continue;
    i.shown = true;
    log("收到" + (i.file ? "文件" : "留言") + " · " + w);
    if (!reading.value) {
      i.unread = true;
      if (visible.value && !busy.value && w !== "放在桌上") {
        if (i.file) {
          parcel.value = true;
          if (!guest.value) animate("mail", 6500);
          clearTimeout(parcelTimer);
          parcelTimer = setTimeout(() => (parcel.value = false), 6500);
        } else animate("mail", 5000);
      }
    }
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
  try {
    file.value = await readAttachment(f);
    offer();
  } catch {
    if (mini.value) small("递送");
    toast("读取失败，请重新选择");
  }
}
function submit() {
  if (!d.room) return mini.value ? small("配对") : show("配对");
  if (!text.value.trim() && !file.value) return toast("写一句话或拖入文件");
  if (when.value === "定时送" && !time.value) return toast("请选择时间");
  dispatchParcel({
    body: text.value,
    file: file.value,
    when: when.value,
    time: time.value ? new Date(time.value).toISOString() : "",
  });
  text.value = "";
  file.value = null;
  when.value = "立即送";
  if (popup.value) size(true, true);
  if (!mini.value)
    toast(!online.value ? "等待对方领取" : "已交给" + resident.value.name);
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
  if (due.value) chosen.value = due.value.slice(0, 10);
  if (kind.value === "提醒 TA") {
    if (!due.value) return toast("请选择时间");
    queue({
      op: "ask",
      title: note.value,
      due: new Date(due.value).toISOString(),
    });
    if (!mini.value) toast("已提出提醒");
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
  if (mini.value) animate("calendar", 2300);
  else if (kind.value !== "提醒 TA")
    toast(
      (kind.value === "共同" ? "已添加共同约定" : "已添加个人约定") +
        " · " +
        chosen.value.slice(5).replace("-", "/"),
      "备忘",
    );
  if (popup.value) size(true, true);
}
function toggle(n) {
  n.done = !n.done;
  sync(n);
  if (n.done && n.kind === "共同") log("共同完成 · " + n.title);
}
function tick() {
  now.value = Date.now();
  flush();
  deliver();
  socialTick();
  if (ws && ws.bufferedAmount) progress.value = ws.bufferedAmount;
  if (busy.value || !visible.value) return;
  const n = d.notes.find(
    (n) =>
      n.kind === "自己" &&
      !n.rang &&
      !n.done &&
      n.due &&
      Date.parse(n.due) <= now.value,
  );
  if (n) {
    toast(n.title, "备忘");
    n.rang = true;
  }
  if (
    d.daily &&
    clock(now.value) === d.daily &&
    d.last !== day() &&
    bare.value &&
    !motion.value &&
    !absent.value &&
    !guest.value &&
    state.value !== "游戏"
  ) {
    d.last = day();
    animate("stretch", 3200);
  }
  if (paused.value) return;
  if (fast.value) demoTick();
  else agentTick();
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
function relativeDate(i) {
  const date = new Date(now.value);
  date.setDate(date.getDate() + i);
  return day(+date);
}
let manualDate = false;
watch(note, (title) => {
  if (popup.value !== "备忘" || manualDate || exiting.value) return;
  const days =
    title.match(
      /今天|今晚|明天|明早|明晚|后天|(?:下周|周|星期)[一二三四五六日天]/g,
    ) || [];
  if (
    days.length !== 1 ||
    /(大后天|上周|下星期|上星期|这周|本周|下下周)/.test(title)
  ) {
    chooseDay(day(), false);
    return;
  }
  const token = days[0];
  const weekday = "一二三四五六日".indexOf(token.slice(-1).replace("天", "日"));
  let offset = token.startsWith("明") ? 1 : token === "后天" ? 2 : 0;
  if (token.includes("周") || token.includes("星期")) {
    const diff = weekday - ((new Date().getDay() + 6) % 7);
    offset = token.startsWith("下周") ? diff + 7 : (diff + 7) % 7;
  }
  chooseDay(relativeDate(offset), false);
});
function chooseDay(date, manual = true) {
  manualDate = manual;
  chosen.value = date;
  if (due.value) due.value = date + due.value.slice(10);
}
function compose(n = null) {
  edit.value = n?.id || "";
  kind.value = n?.kind || (d.room ? "共同" : "自己");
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
const quickWhen = computed({
  get: () => when.value,
  set: (value: string) => {
    if (value === "更多") show("递送");
    else when.value = value;
  },
});
const todayBook = computed(() => album(d.items, date.value, day, clock));
const entries = computed(() => d.logs.filter((i) => day(i.at) === date.value));
const shared = computed(() =>
  d.notes.filter((n) => !n.deleted && n.kind === "共同"),
);
const mins = computed(() =>
  Math.floor(entries.value.reduce((a, b) => a + b.ms, 0) / 60000),
);
const hasKey = ref(false),
  remoteAI = ref(false),
  cloud = computed(() => (hasKey.value || remoteAI.value) && d.cloud),
  lastChoice = ref(""),
  lastResult = ref(""),
  inferred = ref<any>(null),
  thinking = ref(false);
const labels = {
  plan: "约定",
  rest: "休息后送",
  game: "游戏后送",
  hug: "送抱抱",
  night: "送晚安",
  none: "无建议",
  error: "暂不可用",
};
const suggestion = computed(
  () => inferred.value || classify(quick.value, day(now.value)),
);
const label = computed(() => {
  if (!quick.value.trim() || !d.room) return "";
  const intent = suggestion.value?.intent;
  if (
    intent === "plan" &&
    (note.value || edit.value || quick.value.length > 100)
  )
    return "";
  return (
    labels[intent] ||
    (cloud.value && quick.value.length <= 300
      ? thinking.value
        ? "…"
        : "理解"
      : "")
  );
});
let revision = 0;
watch(
  [quick, cloud, () => d.room],
  () => {
    revision++;
    inferred.value = null;
  },
  { flush: "sync" },
);
async function assist() {
  if (!label.value || thinking.value) return;
  const body = quick.value.trim(),
    result = suggestion.value;
  if (!result) {
    const rev = revision;
    thinking.value = true;
    try {
      const answer = await askAgent({
        type: "intent",
        draft: body,
        day: day(),
      });
      if (rev === revision) inferred.value = answer || { intent: "error" };
    } finally {
      thinking.value = false;
    }
    return;
  }
  if (result.intent === "plan") {
    small("备忘");
    chooseDay(result.date);
    note.value = body;
    due.value = result.time ? result.date + "T" + result.time : "";
    quick.value = "";
    return;
  }
  if (result.intent === "hug") {
    sendGesture("hug");
    if (/^(抱抱|抱一下|拥抱)[！!。~～]*$/.test(body)) quick.value = "";
    return;
  }
  if (result.intent === "night") {
    quickSend();
    animate("lie", 3800);
    return;
  }
  if (["rest", "game"].includes(result.intent)) {
    receipt.value = queue({
      body,
      when: result.intent === "game" ? "游戏结束" : "等 TA 休息",
    });
    quick.value = "";
    clearTimeout(receiptTimer);
    receiptTimer = setTimeout(() => (receipt.value = ""), 2300);
  }
}
const idleState = (s) => ["浏览", "发呆", "娱乐"].includes(s);
const canRoam = computed(
  () =>
    visible.value &&
    !busy.value &&
    !working(state.value) &&
    state.value !== "游戏" &&
    !absent.value &&
    !guest.value &&
    !homeCross.value &&
    !visitorCross.value,
);
const blockingHint = computed(() => !!notice.value && !stageIdle.value);
const waitingReply = computed(() => !!replyKind.value && (!stageIdle.value || !!motion.value));
const visitReady = computed(
  () =>
    online.value &&
    d.visits &&
    d.share &&
    d.allow &&
    d.lively &&
    visible.value &&
    bare.value &&
    !busy.value &&
    idleState(state.value) &&
    !roaming.value &&
    !waitingReply.value &&
    !incoming.value.length &&
    !motion.value &&
    !blockingHint.value &&
    !quickTools.value &&
    !parcel.value &&
    !carrying.value &&
    !over.value,
);

const willing = computed(
  () =>
    visible.value &&
    d.allow &&
    d.share &&
    d.lively &&
    !busy.value &&
    idleState(state.value),
);
const paired = computed(
  () =>
    willing.value &&
    online.value &&
    other.value.companion === true &&
    idleState(other.value.state),
);
const playable = computed(
  () =>
    visible.value &&
    d.lively &&
    !busy.value &&
    idleState(state.value) &&
    bare.value &&
    !roaming.value &&
    !over.value &&
    (!blockingHint.value || notice.value === lastResult.value) &&
    !waitingReply.value &&
    !incoming.value.length &&
    motion.value !== "mail" &&
    !parcel.value &&
    !carrying.value &&
    !absent.value &&
    !guest.value &&
    !homeCross.value &&
    !visitorCross.value &&
    !quickTools.value,
);
const stageBlock = computed(() => {
  if (!visible.value || locked.value || d.quiet || sleeping.value) return "rest";
  if (!d.share || !d.allow || !d.lively) return "off";
  if (!bare.value || quickTools.value) return "panel";
  if (roaming.value) return "walk";
  if (!idleState(state.value)) return "busy";
  if (!playable.value || motion.value) return "action";
  return "";
});
function explainWait() {
  if (!online.value) return status.value;
  const own = stageBlock.value;
  const who = own ? "本机" : "对方";
  const why = own || other.value.showBlock;
  if (why === "panel") return who + "请收起窗口";
  if (why === "rest") return who + "已暂停互动";
  if (why === "walk") return who + "请停止漫游";
  if (why === "action") return "等猫咪停下来";
  if (why === "off" || other.value.state === "未共享") return who + "请开启双机演示";
  if (!other.value.state) return "正在同步";
  return who + "暂不可互动";
}
const {
  story,
  beat,
  bounce,
  join: joinDuet,
} = useDuet(
  computed(() => guest.value && !away.value),
  computed(
    () =>
      !!(
        other.value.social &&
        company.value &&
        !parcel.value &&
        !carrying.value &&
        bare.value &&
        visible.value &&
        d.share &&
        d.allow &&
        d.lively &&
        !motion.value &&
        !over.value &&
        !blockingHint.value &&
        !quickTools.value &&
        !waitingReply.value &&
        !incoming.value.length &&
        !roaming.value &&
        idleState(state.value) &&
        (!other.value.autoVisit || d.visits)
      ),
  ),
  computed(() => other.value.scene || ""),
  (name) => {
    if (other.value.autoVisit)
      memory(
        "visit",
        name === "cuddle"
          ? "两只猫碰了碰爪，贴在一起"
          : name === "nap"
            ? "两只猫靠在一起打了个盹"
            : name === "glow"
              ? "两只猫一起追了萤火虫"
              : "两只猫来回拍了一会儿毛线球",
      );
  },
);
// A small live echo stays in the empty doorway. No message, history or offline replay.
const visitSign = computed(() => {
  const prop = beat.value[3] || "";
  if (prop.startsWith("roll") || prop === "ballLeft") return "ball";
  if (prop.startsWith("fly") || prop === "twinkle") return "light";
  if (prop === "dream") return "nap";
  if (prop === "heart" || prop === "spark") return "touch";
  return "";
});
watch(visitSign, () => signal());
const echo = computed(() =>
  !busy.value &&
  !working(state.value) &&
  state.value !== "游戏" &&
  d.lively &&
  d.share &&
  d.allow &&
  ["ball", "light", "nap", "touch"].includes(other.value.visitSign)
    ? other.value.visitSign
    : "",
);
const joint = ["highfive", "yarn", "stars"];
// Coalesce a mailbox replay before showing a single, optional response.
watch([incoming, canReceive, motion, holding], () => {
  clearTimeout(batchTimer);
  if (!canReceive.value && replyKind.value) {
    if (motion.value === gestures[replyKind.value].motion) animate("", 1);
    clearReply();
  }
  if (
    holding.value ||
    !incoming.value.length ||
    !canReceive.value ||
    motion.value
  )
    return;
  batchTimer = setTimeout(() => {
    if (grab || !canReceive.value || motion.value) return;
    const batch = incoming.value;
    if (!batch.length) return;
    const kind = batch.at(-1).kind as Gesture;
    for (const i of batch) i.shown = true;
    clearReply();
    replyKind.value = kind;
    animate(gestures[kind].motion, 4500);
    replyTimer = setTimeout(clearReply, 12000);
  }, 350);
});
watch([visitReady, playable, stageIdle, stageBlock], signal);
let blocked = false,
  pending = false,
  breakCooldown = 0,
  nextScene = Date.now() + 90000,
  justFinished = false,
  round = 0,
  ticket = null,
  active = "",
  epoch = 0,
  nextTicket = 0;
function resetRhythm() {
  d.skips = 0;
  nextTicket = 0;
  nextScene = Date.now() + 90000;
}
function memories() {
  return topics(
    shared.value.filter((n) => !n.date || n.date >= day()),
    d.items,
    Date.now(),
  );
}
function acceptTicket() {
  const selected = memories().find(
    (t) => t.id === ticket?.id && t.draft === ticket.draft,
  );
  ticket = null;
  animate("petting");
  resetRhythm();
  if (selected && !quick.value && d.room) {
    openChat();
    quick.value = selected.draft;
  }
}
function perform(action, topic = null) {
  if (action === "quiet") return;
  active = action;
  ticket = topic;
  animate(action, action === "ticket" ? 8500 : 4600);
  if (joint.includes(action)) cool = Date.now() + 360000;
}
watch(motion, (m, prev) => {
  if (prev === active && active && m !== active) {
    if (active === "ticket" && ticket && !m && playable.value) {
      d.skips = Math.min(4, d.skips + 1);
      nextTicket = Date.now() + 1800000 * (1 + d.skips);
    }
    ticket = null;
    active = "";
  }
});
watch(
  [playable, paired, cloud, state, () => d.room, () => d.allow, leader],
  () => {
    epoch++;
    if (
      active &&
      (!playable.value ||
        (joint.includes(active) && !paired.value) ||
        (active === "ticket" && !d.allow))
    )
      animate("", 1);
    nextScene =
      Date.now() +
      (justFinished
        ? 12000
        : paired.value
          ? leader.value
            ? 45000
            : 67000
          : 90000);
  },
);
watch(state, (s, old) => {
  justFinished = !stageIdle.value && working(old) && idleState(s) && Date.now() >= breakCooldown;
  if (justFinished) nextScene = Date.now() + 12000;
});
const scenesCN = {
  free: "两人空闲",
  solo: "独自休息",
  match: "都有空",
  break: "刚忙完",
};
const actsCN = {
  quiet: "保持安静",
  groom: "理毛",
  stretch: "伸懒腰",
  pounce: "追光",
  lie: "趴下",
  yarn: "玩毛线球",
  highfive: "碰爪",
  ticket: "举话题卡",
  stars: "看星星",
};
async function agentTick(force = "", accelerated = false, manual = false) {
  if (
    (!force && (blocked || (!accelerated && Date.now() < nextScene))) ||
    pending ||
    !playable.value ||
    grab ||
    motion.value
  )
    return;
  const stamp = epoch,
    late = new Date().getHours() >= 22 || new Date().getHours() < 6;
  const sharedPlay =
    paired.value &&
    (manual || leader.value) &&
    (fast.value || Date.now() >= cool);
  const candidates =
    d.room && d.allow && !quick.value && Date.now() > nextTicket
      ? memories()
      : [];
  const choices = stageIdle.value && sharedPlay ? joint : [
    "quiet",
    "stretch",
    "lie",
    "groom",
    "pounce",
    ...(sharedPlay ? joint : []),
    ...(candidates.length ? ["ticket"] : []),
  ];
  const event = justFinished
    ? "break"
    : paired.value
      ? match.value
        ? "match"
        : "free"
      : "solo";
  let action = justFinished
      ? "stretch"
      : sharedPlay
        ? late
          ? "stars"
          : Math.random() < 0.5
            ? "highfive"
            : "yarn"
        : candidates.length && round % 3 === 1
          ? "ticket"
          : ["groom", "pounce", "stretch", "lie"][round % 4],
    index = 0;
  if (force) action = force;
  nextScene = Date.now() + (100000 + Math.random() * 75000) * (1 + d.skips);
  pending = true;
  try {
    let usedAI = false;
    if (cloud.value && !force) {
      const answer = await askAgent({
        type: "scene",
        event,
        late,
        choices,
        last: lastChoice.value,
        topics: candidates.map((c) => c.tag),
      });
      if (answer && choices.includes(answer.action)) {
        action = answer.action;
        index = answer.index;
        usedAI = true;
      }
    }
    if (
      epoch !== stamp ||
      grab ||
      !playable.value ||
      motion.value ||
      !choices.includes(action)
    )
      return;
    const topic = candidates[index];
    if (
      action === "ticket" &&
      (quick.value ||
        !topic ||
        !memories().some((c) => c.id === topic.id && c.draft === topic.draft))
    )
      return;
    if (joint.includes(action)) {
      if (
        !paired.value ||
        (!manual && !leader.value) ||
        (!fast.value && Date.now() < cool)
      )
        return;
      send({ type: "act", msg: "play", action, manual });
    }
    if (justFinished) breakCooldown = Date.now() + 5 * 60000;
    justFinished = false;
    round++;
    perform(action, action === "ticket" ? topic : null);
    lastChoice.value = action;
    lastResult.value =
      (usedAI ? "DeepSeek" : "本地判断") +
      " · " +
      scenesCN[event] +
      " → " +
      actsCN[action];
    if (manual) toast(lastResult.value);
    if (usedAI && joint.includes(action))
      memory("duetAI", "两只猫一起" + actsCN[action]);
  } finally {
    pending = false;
  }
}
// A single elected client schedules shared events. Both clients still check eligibility.
const timing = ref({ first: 0, gap: 30 });
let demoDeadline = 0,
  completed = 0,
  lastDemoAction = 0;
const fast = computed(() => timing.value.first > 0);
const mayPresent = computed(
  () =>
    !paused.value &&
    fast.value &&
    paired.value &&
    leader.value &&
    playable.value &&
    !motion.value &&
    !holding.value,
);
function armDemo() {
  demoDeadline = mayPresent.value
    ? Date.now() + 1000 * (completed ? timing.value.gap : timing.value.first)
    : 0;
}
watch(mayPresent, armDemo);
async function demoTick() {
  if (!mayPresent.value || !demoDeadline || Date.now() < demoDeadline) return;
  demoDeadline = 0;
  const visitTurn = completed++ % 2 === (cloud.value ? 1 : 0);
  if (
    visitTurn &&
    visitReady.value &&
    other.value.visits &&
    other.value.available
  ) {
    nextVisit = 0;
    socialTick(true);
  } else {
    // Share ordinary local decisions, including the normal busy and permission checks.
    await agentTick("", true);
  }
  armDemo();
}
async function exhibition(
  { action, timing: settings, armed = false },
  remote = false,
) {
  if (action === "armed") {
    linked.value = armed;
    if (!armed) {
      paused.value = false;
      api("pauseStatus", false);
      if (previous) {
        const { mode: old, ...prefs } = previous;
        Object.assign(d, prefs);
        mode.value = old;
        previous = null;
      }
    }
    return;
  }
  if (action === "visit" && away.value) { returnTime = 1; socialTick(); return; }
  if (action === "judge" || action === "auto") {
    if (!bare.value) {
      size(true);
      await new Promise((r) => setTimeout(r, 500));
    }
    if (action === "judge" && !cloud.value)
      return toast(
        remoteAI.value || hasKey.value
          ? "请先开启 DeepSeek 情境判断"
          : "当前房间未启用 DeepSeek",
      );
    if (pending || awaiting) return;
    if (!playable.value || grab || motion.value || !paired.value)
      return toast(
        explainWait(),
      );
    demoDeadline = 0;
    await agentTick("", true, true);
    armDemo();
    return;
  }
  if (action === "album") {
    date.value = day();
    show("回顾");
    await nextTick();
    await api("presentNest");
    return;
  }
  if (action === "nest") {
    show("主页");
    await nextTick();
    await api("presentNest");
    return;
  }
  if (action === "pause") {
    paused.value = !paused.value;
    api("pauseStatus", paused.value);
    epoch++;
    armDemo();
    if (linked.value)
      send({
        type: "act",
        msg: "showControl",
        control: "pause",
        paused: paused.value,
      });
    return;
  }
  if (action === "unsaved") return toast("间隔只在本次有效");
  if (action === "timing" || action === "reset") {
    timing.value = settings;
    epoch++;
    completed = 0;
    nextScene =
      Date.now() + (paired.value ? (leader.value ? 45000 : 67000) : 90000);
    nextVisit = Date.now() + 90000;
    if (action === "reset") {
      if (!remote && linked.value)
        send({ type: "act", msg: "showControl", control: "reset" });
      clearTimeout(carryTimer);
      clearTimeout(parcelTimer);
      carrying.value = parcel.value = false;
      lastDemoAction = 0;
      cancelGrab();
      clearReply();
      if (!incoming.value.length) clearTimeout(batchTimer);
      hideTools();
      if (guest.value) send({ type: "act", msg: "送客" });
      away.value = false;
      autoVisit = false;
      returnTime = 0;
      lastTap = lastReceived = lastTouch = 0;
      roaming.value = false;
      if (!carrying.value && !parcel.value) animate("", 1);
      size(true);
    }
    armDemo();
    return;
  }
  if (Date.now() - lastDemoAction < 1100) return;
  if (!visible.value) return;
  if (!bare.value) {
    size(true);
    await new Promise((r) => setTimeout(r, 350));
    if (!bare.value) return;
  }
  if (!online.value) return toast("对方未连接");
  if (busy.value || working(state.value) || state.value === "游戏")
    return toast("当前正在忙");
  if (
    grab ||
    homeCross.value ||
    visitorCross.value ||
    away.value ||
    company.value ||
    carrying.value ||
    motion.value
  )
    return toast("等猫咪停下来");
  if (action === "photo") {
    lastDemoAction = Date.now();
    const room = d.room;
    const image = await api("sample");
    if (room === d.room && online.value)
      dispatchParcel({ file: image, body: "", when: "立即送" });
    return;
  }
  if (action === "hug") {
    lastDemoAction = Date.now();
    return sendGesture("hug");
  }
  if (!paired.value || !playable.value) return toast(explainWait());
  const duet = ["cuddle", "yarn", "glow", "nap"].includes(action);
  if (
    (duet || action === "visit") &&
    (!visitReady.value || !other.value.available)
  )
    return toast("双方需允许串门");
  lastDemoAction = Date.now();
  if (duet || action === "visit") {
    scene = duet ? action : "";
    visit();
    autoVisit = true;
  }
  if (action === "ball") passBall();
}
watch(
  portal,
  (v) => {
    if (v && !away.value && !company.value) choosePath();
  },
  { flush: "sync" },
);
onMounted(async () => {
  const r = await api("load");
  blocked = r.preview || (r.test && !r.timing);
  if (r.timing) timing.value = r.timing;
  if (r.timing && r.demo && !r.json) d.visits = true;
  hasKey.value = r.hasKey;
  demo.value = r.demo || r.test;
  if (r.json) Object.assign(d, JSON.parse(r.json));
  if (r.jury && r.hasKey) d.cloud = true;
  if (r.pairedShow && !r.json && r.initialRoom) {
    d.room = r.initialRoom;
    d.name = "演示机";
    Object.assign(d.pet, { name: "橘子", coat: "#ffb477", wear: "围巾" });
    d.cloud = true;
  }
  if (!r.json || !JSON.parse(r.json).pet) {
    if (r.id === "B") {
      d.pet.name = "橘子";
      d.pet.coat = "#ffb477";
      d.pet.wear = "围巾";
    }
    await save();
  }
  for (const n of d.notes) n.date ||= day();
  if (demo.value)
    Object.assign(d, {
      name: r.id === "A" ? "小林" : "小周",
      url: r.cloudRoom ? d.url : "ws://127.0.0.1:" + r.demoPort,
      room: r.cloudRoom || "a".repeat(32),
      share: true,
    });
  if (r.testDevice) d.device = r.testDevice;
  addr.value = d.url;
  draft.value = d.room;
  ready.value = true;
  if (!demo.value) {
    adapters.value = await api("interfaces");
    hostAddress.value = adapters.value[0]?.address || "";
  }
  if (d.room) restoreConnection();
  else tab.value = "配对";
  linked.value = r.armed;
  liveDemo.value = r.demo && !r.preview && !r.test;
  if (r.demo && !r.preview) mode.value = "浏览";
  if ((r.pairedShow || r.showIdle) && d.room && !linked.value) toggleBooth();
  if ((r.home || r.pairedShow) && !d.room) show("配对");
  if (r.agentPreview) {
    d.notes.push({
      kind: "共同",
      title: "周末一起看电影",
      id: "example",
      date: day(),
    });
    let i = 0;
    const play = () => {
      if (
        !bare.value ||
        !visible.value ||
        !d.lively ||
        motion.value ||
        away.value ||
        guest.value ||
        carrying.value ||
        parcel.value ||
        unread.value ||
        grab ||
        roaming.value ||
        !online.value ||
        busy.value ||
        working(state.value) ||
        state.value === "游戏"
      )
        return;
      const action = [
        "groom",
        "yarn",
        "pounce",
        "highfive",
        "stars",
        "ticket",
        "stretch",
        "lie",
      ][i++ % 8];
      perform(action, action === "ticket" ? memories()[0] : null);
    };
    const first = setTimeout(play, 1400),
      loop = setInterval(play, 6400);
    window.addEventListener(
      "pointerdown",
      () => {
        clearTimeout(first);
        clearInterval(loop);
        blocked = false;
      },
      { once: true },
    );
  } else if (r.preview) {
    mode.value = "浏览";
    d.allow = false;
    let index = 0;
    const play = () => {
      if (!bare.value || !d.partner || busy.value) return;
      const n = index++ % 6;
      if (n === 0 || n === 3) {
        const spin = (r.id === "A") === (n === 0);
        animate(spin ? "spin" : "lie", spin ? 1580 : 3810);
        return;
      }
      const phase = n < 3 ? n - 1 : n - 2;
      if (phase === 0 || phase === 2) {
        if ((phase === 0) === (r.id === "A") && !away.value && !guest.value) {
          visit();
          returnTime = Date.now() + 4300;
        }
        return;
      }
      const kind =
        phase === 1
          ? r.id === "B"
            ? "mail"
            : "gift"
          : r.id === "A"
            ? "hug"
            : "photo";
      animate(kind, 3700);
    };
    const first = setTimeout(play, 1200),
      loop = setInterval(play, 7300);
    window.addEventListener(
      "pointerdown",
      () => {
        clearTimeout(first);
        clearInterval(loop);
      },
      { once: true },
    );
  }
  if (r.test)
    window.check = {
      paused,
      linked,
      stageBlock,
      playFromMenu,
      toggleBooth,
      mini,
      timing,
      todayBook,
      cloud,
      remoteAI,
      lastChoice,
      lastResult,
      askAgent,
      demoDeadline: () => demoDeadline,
      story,
      echo,
      beat,
      bounce,
      canRoam,
      readMail,
      visitReady,
      visible,
      enableScheduler: () => {
        blocked = false;
      },
      sensorReady,
      state,
      deadline: () => nextScene,
      quick,
      assist,
      label,
      motion,
      paired,
      agentTick,
      due,
      openChat,
      playable,
      returnNow: () => {
        returnTime = 1;
        socialTick();
      },
      forceTimers: () => {
        nextGrowth = nextVisit = 0;
        socialTick();
      },
      memory,
      sendGesture,
      passBall,
      ballHere,
      replyKind,
      touch,
      touchPeer,
      animate,
      resident,
      socialTick,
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
  async function sense() {
    const sample = await api("sense");
    locked.value = sample.locked;
    auto.value = sample.state;
    sensorReady.value = sample.ready;
  }
  await sense();
  setInterval(sense, 1000);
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
    @dragover.prevent="
      over = onMyCat($event);
      $event.dataTransfer.dropEffect = 'copy';
    "
    @dragleave="
      (e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) over = false;
      }
    "
    @drop.prevent="dropped"
    @mouseleave="leaveTools"
    @mouseenter="quickTools && holdTools()"
    :class="{ mini, over, exiting, rightSide }"
  >
    <template v-if="mini">
      <Transition name="hint">
        <div
          class="fastbar"
          v-if="quickTools && bare && !notice"
          @mouseenter="holdTools"
        >
          <button @click="touchPeer" title="摸摸隔壁的猫">摸摸</button>
          <button @click="sendGesture('hug')">抱抱</button>
          <button
            :disabled="!online"
            @click="
              hideTools();
              visit();
            "
          >
            {{ away ? "召回" : "串门" }}
          </button>
          <button
            :disabled="
              !paired ||
              !willing ||
              !!replyKind ||
              !!incoming.length ||
              roaming ||
              away ||
              company
            "
            :title="
              paired ? '传毛线球' : '双方共享活动、允许互动且空闲时可传球'
            "
            @click="passBall"
          >
            传球
          </button>
        </div>
      </Transition>
      <Transition name="hint"
        ><div class="nudge" v-if="showHint">
          <button class="hint" @click="followHint" :title="notice">
            {{ notice }}<span v-if="destination"> ›</span>
          </button>
        </div></Transition
      >
      <div class="orbit" v-if="arc" @click.self="size(true)">
        <div class="duo-list" v-if="duoMenu">
          <button class="primary" @click="playFromMenu('auto')">让猫自己选</button>
          <button v-for="[action,label] in duoChoices" :key="action" @click="playFromMenu(action)">{{action==='visit' && away ? '叫它回家' : label}}</button>
          <button @click="playFromMenu('pause')">{{paused ? "继续自主" : "暂停自主"}}</button>
          <button @click="playFromMenu('reset')">复位</button>
        </div>
        <template v-else>
        <button
          v-for="([k, label, path], i) in shortcuts"
          :key="k"
          :data-go="k"
          :title="label"
          :style="point(i)"
          @click="small(k)"
        >
          <svg viewBox="0 0 24 24"><path :d="path" /></svg
          >{{
            { 主页: "猫窝", 递送: "递送", 陪伴: "互动", 备忘: "约定" }[k] || k
          }}
        </button>
        <div class="duo-entry">
          <button class="primary" @click="playFromMenu('auto')">自主互动</button>
          <button @click="duoMenu=true">一起玩</button>
        </div>
        <div class="moves">
          <button @click="trick('spin')">转圈</button
          ><button @click="trick('lie')">趴下</button
          ><button @click="touch">抚摸</button
          ><button @click="rest">{{ sleeping ? "唤醒" : "休眠" }}</button
          ><button @click="stroll">{{ roaming ? "停下" : "漫游" }}</button>
        </div>
        </template>
      </div>
      <div v-if="popup" class="sheet">
        <div class="row">
          <b>{{ pages.find((x) => x[0] === popup)?.[1] }}</b><button
            @click="show('主页')"
          >
            猫窝 ↗
          </button>
        </div>
        <template v-if="popup === '递送'">
          <label class="upload"
            >{{ file?.name || "＋ 添加附件"
            }}<input hidden type="file" @change="pick($event.target.files[0])"
          /></label>
          <input
            maxlength="2000"
            v-model="text"
            placeholder="消息或链接"
            @keydown.enter.prevent="!$event.isComposing && submit()"
          />
          <div class="row">
            <select v-model="quickWhen" aria-label="递送时机">
              <option v-for="x in deliveryTypes.slice(0, 3)">{{ x }}</option>
              <option v-if="!deliveryTypes.slice(0, 3).includes(when)">
                {{ when }}
              </option>
              <option value="更多">更多时间…</option></select
            ><button
              class="primary"
              :disabled="!text.trim() && !file"
              @click="submit"
            >
              确认发送
            </button>
          </div>
          <input
            v-if="when === '定时送'"
            type="datetime-local"
            v-model="time"
          />
          <div class="row" v-if="file || text.trim()">
            <button
              v-if="when === '立即送'"
              class="later"
              @click="
                when = '等 TA 休息';
                submit();
              "
            >
              等 TA 休息再送</button
            ><button v-if="file" @click="file = null">移除附件</button>
          </div>
        </template>
        <template v-if="popup === '陪伴'"
          ><h3>
            {{ online ? peer + " · " + simpleState(other.state) : status }}
          </h3>
          <button :disabled="!online" @click="visit(true)">
            {{ away ? "召回" : "去串门" }}</button><button
            :disabled="!d.room"
            @click="sendGesture('hug')"
          >
            抱抱</button
          ><button
            @click="until = until > now ? 0 : Date.now() + 300000"
            :disabled="!d.allow || !online || busy"
          >
            {{
              !online
                ? "等待上线"
                : !d.allow
                  ? "匹配已关闭"
                  : until > now
                    ? "取消匹配"
                    : "有空 5 分钟"
            }}
          </button>
          <div class="row quiet-row">
            <label><input type="checkbox" v-model="d.quiet" />免打扰</label>
            <span v-if="match">刚好都有空</span>
            <button v-else @click="show('陪伴')">更多状态</button>
          </div></template
        >
        <template v-if="popup === '备忘'"
          ><input
            maxlength="150"
            placeholder="约定内容"
            v-model="note"
            @keydown.enter.prevent="!$event.isComposing && add()"
          />
          <div class="row dates">
            <button
              v-for="(label, i) in ['今天', '明天', '后天']"
              :class="{ active: chosen === relativeDate(i) }"
              @click="chooseDay(relativeDate(i))"
            >
              {{ label }}
            </button>
            <input
              aria-label="日期"
              type="date"
              :value="chosen"
              @change="$event.target.value && chooseDay($event.target.value)"
            />
          </div>
          <label class="row"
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
            <select v-model="kind">
              <option>自己</option>
              <option>共同</option>
              <option>提醒 TA</option></select
            ><button class="primary" :disabled="!note.trim()" @click="add">
              添加
            </button>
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
            placeholder="邀请链接或邀请码"
          /><template v-if="!d.room"
            ><button @click="join(fresh())">创建房间</button
            ><button @click="join(draft.trim())">加入</button></template
          ><template v-else
            ><button
              @click="
                clip.writeText(d.url + '/' + d.room);
                toast('已复制');
              "
            >
              复制邀请</button
            ><button @click="d.quiet = !d.quiet">
              {{ d.quiet ? "关闭免打扰" : "免打扰" }}
            </button></template
          ></template
        >
        <p role="status" v-if="notice">{{ notice }}</p>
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
          <button @click="show('主页')">猫窝</button>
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
            v-if="label"
            class="assist"
            type="button"
            :disabled="
              thinking || ['none', 'error'].includes(suggestion?.intent)
            "
            :title="
              label === '理解'
                ? '将本条草稿交给 DeepSeek 判断意图'
                : label === '送抱抱'
                  ? '只送出拥抱动作'
                  : label
            "
            @click="assist"
          >
            {{ label }}</button
          ><button
            class="primary"
            aria-label="发送"
            title="发送"
            :disabled="!!d.room && !quick.trim()"
          >
            <span v-if="receipt && !quick" role="status">{{
              d.items.find((i) => i.id === receipt)?.ok ? "✓" : "…"
            }}</span><svg
              v-else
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
        :class="{ opened: chat || arc || popup, unread }"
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
        @mouseenter="approach"
        @mouseleave="hover = false"
        @pointercancel="cancelGrab"
        @lostpointercapture.self="cancelGrab"
        @contextmenu.prevent="api('menu')"
      >
        <div
          class="friends"
          :style="pathStyle"
          :data-story="story"
          :class="{ listening: portal, delighted: bounce }"
        >
          <button
            v-if="replyKind && canReceive"
            class="reply-token"
            :aria-label="gestures[replyKind].reply"
            :title="gestures[replyKind].reply"
            @pointerdown.stop
            @click.stop="sendGesture(replyKind)"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path
                v-if="replyKind === 'hug'"
                fill="#e45d7d"
                d="M3 5h6v2h2v2h2V7h2V5h6v2h2v7h-2v2h-2v2h-3v2h-2v2h-4v-2H8v-2H5v-2H3v-2H1V7h2z"
              />
              <path
                v-else-if="replyKind === 'pat'"
                fill="#8863c9"
                d="M2 7h4v5H2zM7 3h4v6H7zm6 0h4v6h-4zm5 4h4v5h-4zM9 11h6v2h2v2h2v5h-5v-1h-4v1H5v-5h2v-2h2z"
              />
              <path
                v-else
                fill="none"
                stroke="#7451b6"
                stroke-width="2.4"
                d="M4 5v5h5M5 10a8 8 0 1 1 0 6"
              />
            </svg>
          </button>
          <Transition name="gate">
            <button
              v-if="portal"
              class="gate"
              :key="motion + sequence"
              :class="motion"
              :style="{ '--fur': d.partner.coat }"
              @pointerdown.stop
              @click.stop="enterGate"
              :aria-label="
                motion === 'mail'
                  ? '听悄悄话'
                  : motion === 'yarn'
                    ? '传回毛线球'
                    : motion === 'hug'
                      ? '回抱'
                      : '看隔壁'
              "
            >
              <span v-if="parcel" class="deliveryIcon" aria-hidden="true"
                >✉</span
              >
              <span class="reach"><i></i></span>
            </button>
          </Transition>
          <div
            v-if="homeCross || absent"
            class="passage homeDoor"
            :class="homeCross"
            :key="'home' + homeCross"
            @pointerdown.stop
            @click.stop="away && visit()"
          >
            <button
              v-if="away && !homeCross"
              aria-label="召回"
              class="pawprint"
            >
              <span :key="echo" :class="['echo', echo]" aria-hidden="true">{{
                echo === "nap"
                  ? "zZ"
                  : echo === "light"
                    ? "✦"
                    : echo === "ball"
                      ? "🧶"
                      : echo === "touch"
                        ? "✧"
                        : "🐾"
              }}</span>
            </button>
          </div>
          <Transition name="glimmer">
            <button
              v-if="beat[3]"
              :key="beat[3]"
              class="duetProp"
              :class="beat[3]"
              aria-label="逗逗两只猫"
              @pointerdown.stop
              @click.stop="joinDuet"
            >
              <svg viewBox="0 0 24 24" shape-rendering="crispEdges">
                <g
                  v-if="
                    beat[3].startsWith('roll') || beat[3].startsWith('ball')
                  "
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="10"
                    fill="#ec6381"
                    stroke="#652c50"
                    stroke-width="2"
                  />
                  <path
                    fill="none"
                    stroke="#ffcfaf"
                    stroke-width="2"
                    d="M3 15Q7 7 17 4M6 19Q8 12 21 8M10 21Q13 15 21 13M5 6L8 9"
                  />
                </g>
                <path
                  v-else-if="beat[3] === 'heart'"
                  d="M3 4h7v3h4V4h7v3h2v6h-3v3h-3v3h-3v3h-4v-3H7v-3H4v-3H1V7h2Z"
                  fill="#ff6287"
                  stroke="#722643"
                  stroke-width="1.4"
                />
                <path
                  v-else-if="beat[3] === 'dream'"
                  d="M3 13h7v2l-5 5h5v2H2v-2l5-5H3ZM12 1h10v3l-7 6h7v3H11v-3l7-6h-6Z"
                  fill="#8169bb"
                  stroke="#fff6ed"
                />
                <path
                  v-else
                  d="M10 1h4v6h3v3h6v4h-6v3h-3v6h-4v-6H7v-3H1v-4h6V7h3Z"
                  fill="#fff392"
                  stroke="#bc6037"
                  stroke-width="1.3"
                />
              </svg>
            </button>
          </Transition>
          <div
            v-if="visitorCross"
            class="passage visitorDoor"
            :class="visitorCross"
            :key="'guest' + visitorCross"
          ></div>
          <Transition name="cross" :duration="{ enter: 1330, leave: 1170 }">
            <div v-if="!absent" class="lane homeLane">
              <Cat
                class="resident"
                :data-owner="resident.id"
                :watching="company && !beat[1]"
                :duet="beat[1]"
                :inverted="rightSide"
                :motion="motion"
                :class="[
                  motion,
                  {
                    travelling: carrying,
                    walking:
                      roaming && canRoam && !hover && !arc && !popup && !chat,
                    snooze: sleeping,
                  },
                ]"
                :state="sleeping ? '离开' : state"
                :carry="carrying"
                :mail="!busy && !carrying && !parcel && motion === 'mail'"
                @read="openChat(true)"
                :coat="resident.coat"
                :wear="resident.wear"
                :title="resident.name"
              /></div
          ></Transition>
          <Transition name="cross" :duration="{ enter: 1330, leave: 1170 }">
            <div v-if="company" class="lane visitorLane">
              <Cat
                guest
                :duet="beat[2]"
                :data-owner="d.partner?.id"
                :carry="parcel"
                :state="petState"
                :coat="d.partner?.coat"
                :wear="d.partner?.wear"
                @click.stop="parcel ? openChat(true) : touchPeer()"
                @pointerdown.stop
              /></div
          ></Transition>
        </div></div
    ></template>
    <template v-else>
      <nav class="dock" v-if="['主页', '聊天', '备忘', '递送'].includes(tab)">
        <button
          v-for="k in ['聊天', '主页', '备忘']"
          :class="{ active: k === tab || (k === '聊天' && tab === '递送') }"
          @click="show(k)"
        >
          {{ k === "备忘" ? "约定" : k === "主页" ? "猫窝" : k }}
        </button>
      </nav>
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
          tab === "主页" ? "我们的猫窝" : pages.find((x) => x[0] === tab)?.[1]
        }}</strong>
        <span
          v-if="notice"
          class="feedback"
          :title="notice"
          @click="notice = ''"
          >{{ notice }}</span><button
          v-if="tab === '主页'"
          title="设置"
          class="gear"
          @click="show('配对')"
        >
          ⚙</button
        ><button class="close" title="返回桌宠" @click="size(true)">×</button>
      </header>
      <Cottage
        :absent="absent"
        v-if="tab === '主页'"
        :d="d"
        :online="online"
        :status="status"
        :peer="peer"
        :state="state"
        :remote="petState"
        :together="together"
        @navigate="show"
        @memory="memory"
        @touch="touchPeer"
        @outfit="(p) => (d.pet = { ...p, custom: true })"
      />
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
          <button type="button" title="文件与定时发送" @click="show('递送')">
            ＋</button
          ><input v-model="quick" maxlength="2000" placeholder="消息" /><button
            v-if="label"
            class="assist"
            type="button"
            :disabled="
              thinking || ['none', 'error'].includes(suggestion?.intent)
            "
            :title="
              label === '理解'
                ? '将本条草稿交给 DeepSeek 判断意图'
                : label === '送抱抱'
                  ? '只送出拥抱动作'
                  : label
            "
            @click="assist"
          >
            {{ label }}</button
          ><button class="primary">发送</button>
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
                :state="state"
                v-if="!absent"
                :coat="resident.coat"
                :wear="resident.wear"
              />
              <h3 v-else>串门中</h3>
              {{ d.pet.name }} · {{ state }}
            </div>
            <div v-if="d.partner && !absent">
              <Cat
                :state="petState"
                :guest="guest"
                :carry="parcel"
                :coat="d.partner.coat"
                :wear="d.partner.wear"
                @click="touchPeer"
              />
              {{ d.partner.name }} ·
              {{ online ? simpleState(petState) : "离线" }}
            </div>
          </div>
        </div>
        <div class="row">
          <button class="primary" @click="show('聊天')">聊天</button
          ><button @click="visit(true)">{{ away ? "召回" : "去串门" }}</button
          ><button @click="sendGesture('hug')">抱抱</button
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
            ><span v-if="stageIdle && !locked">空闲</span><select v-else v-model="mode">
              <option v-for="x in modes">{{ x }}</option></select
            ><label><input type="checkbox" v-model="d.quiet" />免打扰</label>
          </div>
          <label
            ><input
              type="checkbox"
              v-model="d.share"
            />共享活动类别和陪伴意愿</label
          >
          <details v-if="d.share">
            <summary>{{ want || "陪伴意愿" }}</summary>
            <button
              v-for="x in needs"
              :class="{ active: want === x }"
              @click="want = want === x ? '' : x"
            >
              {{ x }}
            </button>
          </details>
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
            @click="show('聊天')"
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
                    : i.stored
                      ? "已暂存"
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
        <div class="daybook">
          <div class="row">
            <b>双人回忆录</b><span>{{ date }}</span>
          </div>
          <img :src="catsPhoto" alt="两只猫依偎在一起" />
          <h2>{{ todayBook.title }}</h2>
          <p>{{ todayBook.line }}</p>
          <div class="daycounts">
            <span
              ><strong>{{ todayBook.sent }}</strong
              >我送出</span
            ><span
              ><strong>{{ todayBook.received }}</strong
              >对方送来</span
            ><span
              ><strong>{{ todayBook.cats }}</strong
              >猫咪互动</span
            >
          </div>
          <p v-if="todayBook.top">最常出现的心意　{{ todayBook.top }}</p>
          <p v-if="todayBook.lastCat">
            {{ todayBook.catTime }}　{{ todayBook.lastCat }}
          </p>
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
          <p v-if="diary(entries)">{{ diary(entries) }}</p>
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
          ><input
            v-model="draft"
            :readonly="!!d.room"
            placeholder="邀请链接或邀请码"
          />
          <template v-if="!d.room"
            ><button class="primary" @click="join(fresh())">创建房间</button
            ><button @click="join(draft.trim())">加入房间</button></template
          >
          <template v-else
            ><button
              @click="
                clip.writeText(d.url + '/' + d.room);
                toast('已复制邀请');
              "
            >
              复制邀请</button
            ><button v-if="!demo && !online" @click="restoreConnection">
              重连</button
            ><button
              v-if="!demo && !d.partner && !d.items.length"
              @click="
                stopHost();
                d.room = draft = '';
                connect();
                status = '未配对';
              "
            >
              取消连接</button
            ><button v-else-if="!demo" @click="unpair">
              解除配对
            </button></template
          >
        </article>
        <article>
          <details v-if="!demo && !d.room && adapters.length">
            <summary>局域网备用</summary>
            <select v-model="hostAddress">
              <option v-for="a of adapters" :key="a.address" :value="a.address">
                {{ a.name }} · {{ a.address }}
              </option></select
            ><button @click="hostLocal">本机开房</button>
          </details>
          <button v-if="!demo && d.room" @click="toggleBooth">
            {{ linked ? "退出双机演示" : "双机演示 · 固定空闲并允许串门" }}
          </button>
          <b>桌宠动作</b
          ><label
            ><input type="checkbox" v-model="d.visits" />允许自主串门</label
          >
          <div class="row">
            <button @click="touch">抚摸</button
            ><button @click="rest">{{ sleeping ? "唤醒" : "休眠" }}</button
            ><button @click="stroll">
              {{ roaming ? "停止漫游" : "开始漫游" }}
            </button>
          </div>
        </article>
        <article>
          <b>猫咪陪伴</b>
          <p>
            <label
              ><input type="checkbox" v-model="d.lively" />空闲时自主活动</label
            >
          </p>
          <p v-if="hasKey || remoteAI">
            <label
              ><input type="checkbox" v-model="d.cloud" />DeepSeek
              情境判断</label
            >
          </p>
          <p v-if="cloud">
            发送情境、动作候选与话题类别。点「理解」才发送当前草稿。
          </p>
          <p v-else>本地判断</p>
          <button v-if="cloud" @click="exhibition({ action: 'judge', timing })">
            现在判断
          </button>
          <span v-if="cloud && lastResult">{{ lastResult }}</span>
          <button v-if="d.skips" @click="resetRhythm">恢复互动频率</button>
          <p>
            <label
              ><input
                type="checkbox"
                v-model="d.allow"
              />允许空闲匹配与双猫互动</label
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
