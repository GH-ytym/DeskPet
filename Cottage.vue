<script setup lang="ts">
import { computed, ref } from "vue";
import Cat from "./Cat.vue";
const p = defineProps([
  "absent",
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
      <svg viewBox="0 0 360 188" class="decor">
        <defs>
          <linearGradient id="nest" x2="0" y2="1">
            <stop stop-color="#ffe7be" />
            <stop offset="1" stop-color="#ed9571" />
          </linearGradient>
          <radialGradient id="linen">
            <stop stop-color="#fffbee" />
            <stop offset="1" stop-color="#ffc791" />
          </radialGradient>
        </defs>
        <ellipse
          cx="180"
          cy="159"
          rx="146"
          ry="19"
          fill="#9e5a5e"
          opacity=".13"
        />
        <path
          d="M30 111Q26 60 89 54Q180 35 271 54Q334 60 330 111L317 145Q308 173 180 173T43 145Z"
          fill="url(#nest)"
          stroke="#b06251"
          stroke-width="3"
        />
        <ellipse
          cx="180"
          cy="103"
          rx="139"
          ry="46"
          fill="url(#linen)"
          stroke="#e6916f"
          stroke-width="3"
        />
        <path
          d="M44 131 Q180 199 316 131"
          stroke="#fff2c5"
          stroke-dasharray="6 6"
          stroke-width="3"
          fill="none"
        />
        <path fill="#f5a787" d="M177 28l-9-8a5 5 0 0 1 9-5a5 5 0 0 1 9 5z" />
        <g
          v-if="records.some((i) => i.kind === 'yarn')"
          transform="translate(52 149)"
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
      <button
        v-if="!absent"
        title="给我的猫换装"
        class="mineCat"
        @click="open('换装')"
      >
        <Cat v-bind="d.pet" :state="state" /><span>{{ d.pet.name }} ✎</span>
      </button>
      <button
        :title="'摸摸' + who"
        v-if="d.partner && !absent"
        class="theirCat"
        @click="emit('touch')"
      >
        <Cat v-bind="d.partner" :state="remote" /><span>{{ who }}</span>
      </button>
      <div class="visiting" v-else-if="absent">串门中</div>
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
      <b>猫窝回忆</b><span>›</span>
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
  aspect-ratio: 360/188;
  background:
    radial-gradient(ellipse at 50% 90%, #ffe9d3, transparent 69%), #fff8ed;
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
  width: 10%;
  top: 12%;
  left: 3%;
}
.room .frame {
  right: 4%;
  top: 10%;
  width: 11%;
  aspect-ratio: 1;
  background: #fff;
  border: 3px solid white;
  box-shadow: 0 2px 6px #91524735;
  color: #945f48;
  rotate: 7deg;
  border-radius: 7px;
}
.room .frame span {
  padding: 0;
  font-size: 19px;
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
  bottom: 18%;
  width: 30%;
  left: 19%;
  line-height: 1;
}
.room .theirCat {
  left: 51%;
}
.room span {
  display: inline-block;
  background: #fff8e2c9;
  padding: 3px 7px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: middle;
  border-radius: 12px;
  max-width: 100%;
}
.visiting {
  position: absolute;
  inset: 54% 0 auto;
  text-align: center;
  color: #713a30;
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
