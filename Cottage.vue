<script setup lang="ts">
import { computed, ref } from "vue";
import Cat from "./Cat.vue";
const p = defineProps([
  "d",
  "peer",
  "state",
  "remote",
  "online",
  "status",
  "together",
]);
const emit = defineEmits(["memory", "touch", "navigate", "outfit"]);
const panel = ref(""),
  draft = ref(""),
  pet = ref<any>({});
const records = computed(() =>
  p.d.items
    .filter((i) => i.op === "house")
    .slice()
    .sort((a, b) => b.created - a.created || b.id.localeCompare(a.id)),
);
const growth = computed(() =>
  records.value.filter((i) => ["sun", "water", "match"].includes(i.kind)),
);
const stage = computed(() => Math.min(3, Math.floor(growth.value.length / 2)));
const flower = computed(
  () =>
    ["#ffb02b", "#f18b96", "#bd9be5", "#fff3c9"][
      Math.max(0, Math.floor((growth.value.length - 6) / 6)) % 4
    ],
);
const pictures = computed(() =>
  p.d.items
    .filter(
      (i) =>
        !i.op &&
        i.file &&
        /^image\/(png|jpeg|webp|gif)$/.test(i.file.mime) &&
        (i.mine ? i.ok : i.shown),
    )
    .reverse(),
);
const photo = computed(() =>
  pictures.value.find(
    (x) => x.id === records.value.find((i) => i.kind === "photo")?.value,
  ),
);
const last = computed(() => records.value[0]);
const stamp = (t) =>
  new Date(t).toLocaleString("zh-CN", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const source = (f) => "data:" + f.mime + ";base64," + f.data;
function open(k) {
  if (k === "换装") pet.value = { ...p.d.pet };
  else if (!p.d.room) return emit("navigate", "配对");
  panel.value = k;
}
function create(k, l, v = "") {
  emit("memory", k, l, v);
  panel.value = "";
  draft.value = "";
}
function save() {
  emit("outfit", { ...pet.value, name: pet.value.name.trim() });
  panel.value = "";
}
const who = computed(() => p.d.partner?.name || "等你来");
</script>
<template>
  <section class="cottage">
    <div class="row names">
      <b>{{ d.name }} {{ d.partner ? "和 " + peer : "" }}</b
      ><button @click="emit('navigate', '配对')">
        <i :class="{ green: online }"></i
        >{{
          online
            ? together
              ? "共同专注"
              : ["未知", "未共享"].includes(remote)
                ? "在线"
                : remote
            : status
        }}
      </button>
    </div>
    <div class="room">
      <svg viewBox="0 0 388 287" class="decor" preserveAspectRatio="none">
        <defs>
          <linearGradient id="plaster" x2="0" y2="1">
            <stop stop-color="#f9dcb8" />
            <stop offset="1" stop-color="#ffeecf" />
          </linearGradient>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stop-color="#96c9d7" />
            <stop offset="1" stop-color="#ffe7b6" />
          </linearGradient>
          <pattern
            id="boards"
            width="120"
            height="36"
            patternUnits="userSpaceOnUse"
          >
            <rect width="120" height="36" fill="#e8ae83" />
            <path d="M0 1H120M0 19H120M21 1V19M79 19V36" stroke="#d89771" />
          </pattern>
        </defs>
        <rect width="388" height="287" fill="url(#plaster)" />
        <rect y="190" width="388" height="97" fill="url(#boards)" />
        <path d="M0 187H388" stroke="#b37b5c" stroke-width="9" />
        <rect
          x="121"
          y="21"
          width="146"
          height="122"
          rx="38"
          fill="url(#sky)"
          stroke="#bc8454"
          stroke-width="6"
        />
        <circle cx="218" cy="59" r="17" fill="#fff3bd" />
        <path
          d="M124 103Q164 55 211 105Q243 80 264 101L258 126H129Z"
          fill="#84afa2"
        />
        <path
          d="M126 110Q169 89 209 116Q244 93 262 109L254 133H134Z"
          fill="#598c7b"
        />
        <path d="M194 24V135M124 78H265" stroke="#fff6e2" stroke-width="5" />
        <path
          d="M109 16H151Q162 52 128 90L146 140H102Z M279 16H237Q226 52 260 90L242 140H286Z"
          fill="#e99676"
        />
        <path
          d="M105 91L131 86M257 86L283 91"
          stroke="#fff0b3"
          stroke-width="6"
        />
        <rect x="100" y="132" width="188" height="10" rx="5" fill="#ad7251" />
        <path
          d="M0 14Q192 85 388 14"
          fill="none"
          stroke="#996351"
          stroke-width="1.7"
        />
        <circle
          v-for="x in [18, 57, 96, 135, 174, 213, 252, 291, 330, 369]"
          :cx="x"
          :cy="20 + (142 * x * (388 - x)) / 150544"
          r="5"
          fill="#fff8b7"
          stroke="#ddad63"
        />
        <ellipse
          cx="194"
          cy="229"
          rx="156"
          ry="47"
          fill="#b47457"
          opacity=".35"
        />
        <ellipse cx="194" cy="224" rx="154" ry="46" fill="#fdf0cc" />
        <ellipse
          cx="194"
          cy="224"
          rx="143"
          ry="39"
          stroke="#d88d70"
          stroke-dasharray="5 5"
          stroke-width="2"
          fill="#f8d5b0"
        />
        <g
          v-if="records.some((i) => i.kind === 'yarn')"
          transform="translate(39 235)"
        >
          <path
            d="M0 1q-15 12-24 3t-12 3"
            stroke="#bb4a68"
            stroke-width="3"
            fill="none"
          />
          <circle r="14" fill="#ea6982" stroke="#8d425d" stroke-width="2" />
          <path
            d="M-12 4Q-4-5 9-9M-9 9Q0 0 12-4M-4 12Q4 4 13 2"
            fill="none"
            stroke="#ffc4b2"
            stroke-width="3"
          />
        </g>
        <rect x="0" y="151" width="102" height="9" rx="4" fill="#ad7251" />
        <rect x="287" y="151" width="101" height="9" rx="4" fill="#ad7251" />
        <g transform="translate(309 114)">
          <rect width="47" height="37" rx="4" fill="#aa7258" />
          <rect x="4" y="6" width="39" height="25" rx="3" fill="#df9e77" />
          <path d="M23 15v6" stroke="#fff0be" stroke-width="7" />
        </g>
      </svg>
      <button class="plant" title="共同植物" @click="open('窗台')">
        <svg viewBox="0 0 76 110">
          <path d="M38 90V37" stroke="#51866b" stroke-width="4" />
          <path fill="#548b66" d="M38 74Q7 74 9 47Q36 45 38 74" />
          <path fill="#84ae69" d="M38 59Q38 31 66 35Q68 59 38 59" />
          <path
            v-if="stage > 0"
            d="M38 45Q16 43 20 24Q39 24 38 45"
            fill="#67965b"
          />
          <g v-if="stage >= 2">
            <circle
              v-for="a in 7"
              :cx="38 + Math.cos((a * 6.28) / 7) * 12"
              :cy="26 + Math.sin((a * 6.28) / 7) * 12"
              :r="stage === 3 ? 10 : 6"
              :fill="flower"
            />
            <circle cx="38" cy="26" r="10" fill="#845135" />
          </g>
          <path d="M17 78H59L54 106H23Z" fill="#cb694b" />
          <rect x="13" y="74" width="50" height="10" rx="4" fill="#ee8a5d" />
        </svg>
      </button>
      <button class="frame" title="更换合照" @click="open('相框')">
        <img v-if="photo" :src="source(photo.file)" /><span v-else>＋</span>
      </button>
      <button class="box" title="物品与留言" @click="open('收藏')"></button>
      <button title="给我的猫换装" class="mineCat" @click="open('换装')">
        <Cat v-bind="d.pet" :state="state" /><span>{{ d.pet.name }} ✎</span>
      </button>
      <button
        :title="'摸摸' + who"
        v-if="d.partner"
        class="theirCat"
        @click="emit('touch')"
      >
        <Cat v-bind="d.partner" :state="remote" /><span>{{ who }}</span>
      </button>
      <button v-else class="join" @click="emit('navigate', '配对')">
        {{ d.room ? "邀请对方" : "配对" }}
      </button>
    </div>
    <div class="tools">
      <button @click="create('water', d.name + ' 给花浇了水')">浇水</button
      ><button @click="open('留言')">留言</button
      ><button @click="open('礼物')">送礼</button
      ><button @click="emit('navigate', '陪伴')">互动</button>
    </div>
    <button class="shelf" @click="panel = '收藏'">
      <b :key="last?.id">{{ last ? last.label : "共同收藏" }}</b><span>›</span>
    </button>
    <button class="shelf" @click="emit('navigate', '回顾')">
      <b>小屋回忆</b><span>›</span>
    </button>
    <Transition name="shade"
      ><div class="shade" v-if="panel" @click.self="panel = ''">
        <article>
          <div class="row">
            <b>{{ panel }}</b><button @click="panel = ''">×</button>
          </div>
          <template v-if="panel === '换装'">
            <Cat class="portrait" v-bind="pet" />
            <input v-model="pet.name" maxlength="10" placeholder="宠物名字" />
            <div class="row">
              <button
                v-for="color in [
                  '#aaa2ed',
                  '#ffb477',
                  '#eee5d3',
                  '#a2c9b7',
                  '#ed9dad',
                ]"
                class="swatch"
                :style="{ background: color }"
                @click="pet.coat = color"
              >
                {{ color === pet.coat ? "✓" : "" }}
              </button>
            </div>
            <div class="row">
              <button
                v-for="w in ['铃铛', '围巾', '蝴蝶结', '无']"
                :class="{ active: w === pet.wear }"
                @click="pet.wear = w"
              >
                {{ w }}
              </button>
            </div>
            <button class="primary" :disabled="!pet.name.trim()" @click="save">
              保存
            </button></template
          >
          <template v-if="panel === '窗台'">
            <h3>
              {{ ["新芽", "抽叶", "花苞", "盛开"][stage] }} ·
              {{ growth.length }} 次成长
            </h3>
            <button
              class="primary"
              @click="create('water', d.name + ' 给花浇了水')"
            >
              浇一次水
            </button>
            <p v-for="e in growth.slice(0, 5)">
              {{ stamp(e.created) }} · {{ e.label }}
            </p></template
          >
          <template v-if="panel === '留言'">
            <textarea
              maxlength="100"
              placeholder="写张便签"
              v-model="draft"
            /><button
              class="primary"
              :disabled="!draft.trim()"
              @click="create('note', d.name + ' 留言：' + draft)"
            >
              贴上去
            </button></template
          >
          <template v-if="panel === '礼物'"
            ><button
              v-for="g in ['☕ 咖啡', '🌷 郁金香', '🍬 糖果', '🎂 小蛋糕']"
              @click="create('gift', d.name + ' 留下了 ' + g, g)"
            >
              {{ g }}</button
            ><button @click="emit('navigate', '递送')">送文件</button></template
          >
          <template v-if="panel === '相框'"
            ><button @click="emit('navigate', '递送')">分享新照片</button
            ><button
              v-for="i in pictures"
              @click="create('photo', d.name + ' 换了合照', i.id)"
            >
              <img :src="source(i.file)" width="90" /></button
          ></template>
          <template v-if="panel === '收藏'"
            ><p v-if="!records.length">还没有共同收藏</p>
            <p v-for="e in records" :key="e.id">
              {{ stamp(e.created) }} · {{ e.label }}
            </p></template
          >
        </article>
      </div></Transition
    >
  </section>
</template>
<style scoped>
.cottage {
  padding: 4px 17px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.names {
  padding: 0 4px;
}
.names button {
  background: none;
  padding: 1px;
  color: #656071;
}
.names i {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #afa8b8;
  margin-right: 6px;
}
.names .green {
  background: #338565;
}
.room {
  position: relative;
  aspect-ratio: 388/287;
  border-radius: 21px;
  overflow: hidden;
  flex-shrink: 0;
}
.decor {
  width: 100%;
  height: 100%;
  display: block;
}
.room button {
  position: absolute;
  background: none;
  margin: 0;
  padding: 0;
  transition: transform 0.18s;
}
.room button:hover {
  transform: translateY(-4px);
}
.room .plant {
  width: 18%;
  bottom: 46%;
  left: 4%;
}
.room .box {
  width: 16%;
  height: 16%;
  top: 39%;
  right: 6%;
}
.room .frame {
  right: 6%;
  top: 16%;
  width: 15%;
  height: 21%;
  border: 5px solid #9d6249;
  box-shadow: 0 2px 0 #995937;
  background: linear-gradient(#a5d6ce, #fff2bd);
  border-radius: 4px;
  color: #704734;
  font-size: 24px;
}
.frame img {
  height: 100%;
  width: 100%;
  margin: 0;
  object-fit: cover;
  border-radius: 0;
}
.room .mineCat,
.room .theirCat {
  bottom: 7%;
  width: 30%;
  left: 18%;
  line-height: 1;
}
.room .theirCat {
  left: 52%;
}
.room span {
  display: inline-block;
  background: #fff8e2c9;
  padding: 4px 9px;
  border-radius: 12px;
  max-width: 100%;
}
.room .join {
  bottom: 20%;
  right: 18%;
  background: white;
  padding: 7px 13px;
}
.tools {
  display: flex;
  gap: 6px;
}
.tools button {
  flex: 1;
  margin: 0;
  background: #eee8fb;
  color: #60449a;
}
.shelf {
  background: white;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 9px 14px;
  margin: 0;
  text-align: left;
}
.shelf b {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.shelf span {
  font-size: 18px;
}
.shade {
  position: absolute;
  inset: 0;
  background: #26162a40;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 5;
}
.shade article {
  width: 88%;
  max-height: 80%;
  overflow: auto;
  box-shadow: 0 14px 40px #36203b30;
}
.portrait {
  width: 120px;
  margin: auto;
  display: block;
}
.swatch {
  width: 35px;
  height: 35px;
  border-radius: 50%;
  padding: 0;
}
</style>
