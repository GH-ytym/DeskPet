<script setup>
import { computed, ref, watch, onBeforeUnmount } from "vue";
const p = defineProps({
  pink: Boolean,
  coat: String,
  wear: String,
  state: String,
  carry: Boolean,
  guest: Boolean,
  motion: String,
  watching: Boolean,
  duet: String,
  inverted: Boolean,
  mail: Boolean,
});
const cozy = computed(() =>
  ["lean", "smile", "blink", "meet"].includes(p.duet),
);
const hug = computed(() => ["hug", "hugSent"].includes(p.motion));
const joy = ref(false),
  happy = computed(() => joy.value || hug.value || p.motion === "petting"),
  work = computed(() => ["办公", "学习", "编程", "专注"].includes(p.state)),
  sleep = computed(() =>
    p.duet
      ? p.duet === "doze"
      : !p.carry &&
        !p.motion &&
        !happy.value &&
        ["发呆", "离开"].includes(p.state),
  );
let timer;
onBeforeUnmount(() => clearTimeout(timer));
function pet() {
  joy.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (joy.value = false), 1800);
}
// Pixel rows are merged into one path per colour. Mirror only the symmetric layers.
function sprite(rows, mirror = false) {
  const layers = {};
  rows.forEach((row, y) => {
    if (mirror) {
      row = row.padEnd(16, ".");
      row += Array.from(row).reverse().join("");
    }
    for (const m of row.matchAll(/([^.])\1*/g)) {
      const c = m[1],
        w = m[0].length;
      layers[c] =
        (layers[c] || "") +
        "M" +
        m.index +
        " " +
        y +
        "h" +
        w +
        "v1h-" +
        w +
        "Z";
    }
  });
  return Object.entries(layers);
}
// Original side view, profile faces the portal. Back and paws have separate silhouettes.
const profile = sprite([
  ".......###........###",
  ".......#ll##....##lc#",
  ".......#lpp#####lccc#",
  "......#llppclllccpss#",
  ".....#lccpccccccppccs#",
  "....#llcccccccccpccls#",
  "...#lcccsccscccccccsss#",
  "...#cccscsccccccccccss#",
  "..#lwwwcccccccccccscss#",
  "..#www####cccccccccsss#",
  "..#www#w##ccccccccccss#",
  ".##www####ccccccccccss#",
  ".#wwww#dd#cbbbccccsss#",
  "..#wwwwwwwcpppcccssss#",
  "...#w#wwwwwwwwwssss##",
  "....##wwwwwwwwsss##",
  "......###########",
]);
const flank = sprite([
  "........##############",
  "......##lccscccscccllc##",
  ".....#llcccscccsccccccsc#",
  "....#lwwcccccccscccccccss#",
  "....#cwwwwcccccccccccssss#",
  "....#cwwwwwwwwcccccscssss#",
  ".....#swwwwwwwwwwwcsssss#",
  "......#wwww#######sssss#",
  ".......####.......#####",
]);
const direction = ref(0);
watch(
  () => p.motion,
  (action, _, cleanup) => {
    direction.value = 0;
    if (
      action !== "spin" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const frames = [1, 2, 2, 3, 4, 4, 5, 6, 6, 7, 0];
    let i = 0;
    const timer = setInterval(() => {
      direction.value = frames[i++];
      if (i === frames.length) clearInterval(timer);
    }, 127);
    cleanup(() => clearInterval(timer));
  },
);
const pixel = {
  loaf: sprite(
    [
      "..........######",
      ".......###llcccc",
      ".....##lccccccss",
      "...##lcccccssccc",
      "..#llccccssccccc",
      ".#lccscccccccccc",
      ".#lcccscccccwwww",
      "#lcccccscwwwwwww",
      "#ccsccsswwwwwwww",
      "#cccsswwwwwwwwww",
      ".#sswwwwwwwwwwww",
      "..##ssssssssssss",
      "....############",
    ],
    true,
  ),
  face: sprite(
    [
      "......###",
      ".....#lll##",
      ".....#lcccl#####",
      "....#lcppccllllc",
      "....#lppbpccsscc",
      "....#cpppcccsccc",
      "...#llcccccscclw",
      "..#llccccccccclw",
      "..#lcccccccccclw",
      ".#lccsccccccclww",
      ".#lcscccccccclww",
      ".#lccccccccclwww",
      ".#csccccccclwwww",
      ".#ccsccccclwwwww",
      "..#scppbcwwwwwww",
      "..#sccppwwwwwwww",
      "...##sswwwwwwwww",
      ".....##sswwwwwww",
      ".......###ssssss",
      "..........######",
    ],
    true,
  ),
  torso: sprite(
    [
      ".......#########",
      "......#llcccccww",
      ".....#lccccccwww",
      ".....#cccsccwwww",
      "....#lccscccwwww",
      "....#lcccsccwwww",
      "....#scsscccwwww",
      "....#sccscccwwww",
      ".....#ssswwwssss",
      "......##########",
    ],
    true,
  ),
  tail: sprite([
    ".....####",
    "....#wwwl#",
    "....#wwwc#",
    "....#sscc#",
    ".....#lcs#",
    ".....#ccs#",
    "....#sscs#",
    "####lccss#",
    "#lcccsss#",
    "#sssss##",
    "######",
  ]),
  paw: sprite([".####.", "#wwww#", "#wwww#", "#wppw#", ".####."]),
  heart: sprite([
    "..####...####..",
    ".#llll#.#llrr#.",
    "#rlwrrr#rrrrrr#",
    "#rlrrrrrrrrrrr#",
    "#rrrrrrrrrrrrr#",
    ".#rrrrrrrrrrd#.",
    "..#rrrrrrrrd#..",
    "...#rrrrrrd#...",
    "....#rrrrd#....",
    ".....#rrd#.....",
    "......#d#......",
    ".......#.......",
  ]),
  mail: sprite([
    "################",
    "#wwwwwwwwwwwwww#",
    "##wwwwwwwwwwww##",
    "#w##wwwwwwww##w#",
    "#www##wwww##www#",
    "#wwwww#rr#wwwww#",
    "#wwwwwwrrwwwwww#",
    "#pppppppppppppp#",
    "################",
  ]),
};
const palette = computed(() => ({
  "#": "#332137",
  c: p.coat || "#aba4f0",
  l: "color-mix(in srgb, " + (p.coat || "#aba4f0") + " 54%,white)",
  s: "color-mix(in srgb, " + (p.coat || "#aba4f0") + " 72%,#492745)",
  p: "#ffb8a4",
  b: "#fc8387",
  w: "#fff3dd",
  r: "#fc4868",
  d: "#aa4959",
}));
</script>
<template>
  <svg
    viewBox="0 0 32 31"
    shape-rendering="crispEdges"
    @click="!motion && pet()"
    :data-pose="duet"
    :class="{
      togetherPose: !!duet,
      lookRight: guest || inverted,
      watching,
      lying: motion === 'lie',
      happy,
      work,
      sleep,
      carry,
      guest,
      hugging: hug,
      waving: motion === 'wave',
      stretching: motion === 'stretch',
      delivering: motion === 'mail',
      play: !duet && ['娱乐', '游戏'].includes(state),
    }"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path fill="#251833" opacity=".23" d="M5 28h22v1h-2v1H7v-1H5z" />
    <g class="stride" fill="#332137">
      <g class="trail" transform="translate(22 10)">
        <path v-for="[k, d] in pixel.tail" :fill="palette[k]" :d="d" />
      </g>
      <g transform="translate(3 17)">
        <path v-for="[k, d] in flank" :fill="palette[k]" :d="d" />
      </g>
      <g class="runner">
        <g transform="translate(0 4)">
          <path v-for="[k, d] in profile" :fill="palette[k]" :d="d" />
        </g>
        <path
          v-if="wear !== '无'"
          :fill="wear === '围巾' ? '#e44c3a' : '#358585'"
          d="M7 20h12v2H7z"
        />
        <path v-if="wear === '铃铛'" fill="#ffbd42" d="M7 21h3v3H7z" />
      </g>
      <g v-for="x in [6, 21]" :transform="'translate(' + x + ' 24)'">
        <g :class="x === 6 ? 'fore' : 'hind'">
          <path v-for="[k, d] in pixel.paw" :fill="palette[k]" :d="d" />
        </g>
      </g>
    </g>
    <g
      v-if="direction >= 2 && direction <= 6"
      fill="#30233a"
      :transform="direction > 4 ? 'translate(32 0) scale(-1 1)' : ''"
    >
      <g class="turnSteps">
        <g v-if="direction === 2 || direction === 6">
          <g transform="translate(21 15)">
            <g class="tail">
              <path v-for="[k, d] in pixel.tail" :fill="palette[k]" :d="d" />
            </g>
          </g>
          <g transform="translate(1 17)">
            <path v-for="[k, d] in flank" :fill="palette[k]" :d="d" />
          </g>
          <g transform="translate(0 3)">
            <path v-for="[k, d] in profile" :fill="palette[k]" :d="d" />
          </g>
          <path d="M1 16h6v1H1zm1 3h5v1H2z" />
          <path
            v-if="wear !== '无'"
            :fill="wear === '围巾' ? '#ee493a' : '#307f83'"
            d="M8 21h10v2H8z"
          />
          <path v-if="wear === '铃铛'" fill="#ffbd42" d="M7 22h3v3H7z" />
          <g v-for="x in [6, 19]" :transform="'translate(' + x + ' 24)'">
            <path v-for="[k, d] in pixel.paw" :fill="palette[k]" :d="d" />
          </g>
        </g>
        <g v-else>
          <g transform="translate(1 18)">
            <path
              v-for="[k, d] in flank"
              :fill="k === 'w' ? palette.s : palette[k]"
              :d="d"
            />
          </g>
          <g
            :transform="
              direction === 4
                ? 'translate(0 2)'
                : 'translate(-1 3) scale(.91 1)'
            "
          >
            <path
              v-for="[k, d] in pixel.face"
              :fill="['p', 'b', 'w', 'l'].includes(k) ? palette.c : palette[k]"
              :d="d"
            />
          </g>
          <path :fill="palette.s" d="M11 6h2v4h-2zM15 5h2v7h-2zM19 6h2v4h-2z" />
          <path v-if="wear === '围巾'" fill="#ef5046" d="M8 21h16v2H8z" />
          <g
            :transform="
              'translate(16 17) rotate(' + (direction === 4 ? -34 : -6) + ')'
            "
          >
            <path v-for="[k, d] in pixel.tail" :fill="palette[k]" :d="d" />
          </g>
        </g>
      </g>
    </g>
    <g
      v-else
      class="body"
      :class="{ quarter: direction === 1 || direction === 7 }"
      fill="#30233a"
      :transform="direction === 7 ? 'translate(32 0) scale(-1 1)' : ''"
    >
      <g transform="translate(21 16)">
        <g class="tail">
          <path v-for="[k, d] in pixel.tail" :fill="palette[k]" :d="d" />
        </g>
      </g>
      <g
        v-if="sleep || motion === 'lie'"
        class="loaf"
        transform="translate(0 16)"
      >
        <path v-for="[k, d] in pixel.loaf" :fill="palette[k]" :d="d" />
      </g>
      <g class="chest" transform="translate(0 19)">
        <path v-for="[k, d] in pixel.torso" :fill="palette[k]" :d="d" />
      </g>
      <g class="head">
        <g transform="translate(0 2)">
          <path v-for="[k, d] in pixel.face" :fill="palette[k]" :d="d" />
        </g>
        <path
          fill="#fff"
          opacity=".55"
          d="M10 7h3v1h-3zM9 8h2v1H9zM4 13h1v2H4z"
        />
        <path :fill="palette.s" d="M17 5h2v2h-1v1h-1zM13 5h2v3h-1V7h-1z" />
        <g class="features">
          <g v-if="!sleep && !happy && !cozy && motion !== 'lie'" class="eyes">
            <g v-for="x in [7, 20]" :transform="'translate(' + x + ' 12)'">
              <path d="M1 -1h3v1h1v4H4v1H1V4H0V0h1z" />
              <path fill="white" d="M1 0h2v2H1z" />
              <path fill="#91607a" d="M1 3h3v1H1z" />
            </g>
          </g>
          <path
            v-else-if="happy || cozy"
            d="M7 14h1v-1h3v1h1v1h-1v-1H8v1H7zM20 14h1v-1h3v1h1v1h-1v-1h-3v1h-1z"
          />
          <path v-else d="M7 14h5v1H7zM20 14h5v1h-5z" />
          <path
            d="M15 15h2v1h-2zM15.5 16h1v1h-1zM13 16h1v1h-1zM18 16h1v1h-1zM14 17h2v1h-2zM16 17h2v1h-2z"
          />
          <path d="M0 14h4v1H0zM1 17h4v1H1zM28 14h4v1h-4zM27 17h4v1h-4z" />
        </g>
        <g v-if="wear === '蝴蝶结'">
          <path d="M20 4h3v1h2V4h3v6h-3V9h-2v1h-3z" />
          <path fill="#ff6588" d="M21 5h1v1h5v3h-1V8h-4v1h-1z" />
          <path fill="#fff4aa" d="M23 6h2v2h-2z" />
        </g>
      </g>
      <g class="collar" v-if="wear === '围巾'">
        <path d="M8 21h16v3h-2v3h-4v-3H8z" />
        <path fill="#ed4841" d="M9 21h14v2h-2v3h-2v-3H9z" />
        <path fill="#ffab69" d="M10 21h8v1h-8zM19 24h2v1h-2z" />
      </g>
      <g class="collar" v-if="wear === '铃铛'">
        <path fill="#347d81" d="M9 21h14v1H9z" />
        <path d="M14 21h4v1h1v3h-1v1h-4v-1h-1v-3h1z" />
        <path fill="#ffbe41" d="M14 22h4v3h-4z" />
        <path fill="#fffed3" d="M14 22h2v1h-2z" />
        <path d="M15 24h2v1h-2z" />
      </g>
      <Transition name="prop">
        <g v-if="hug" class="token">
          <g transform="translate(9 18)">
            <path v-for="[k, d] in pixel.heart" :fill="palette[k]" :d="d" />
          </g>
        </g>
        <g v-else-if="motion === 'gift'" class="token">
          <path d="M9 20h3v-2h3v1h2v-1h3v2h3v4h-1v5H10v-5H9z" />
          <path fill="#ffc456" d="M11 23h10v5H11z" />
          <path
            fill="#ff4f67"
            d="M10 21h12v2H10zM15 23h2v5h-2zM13 19h2v1h-2zM17 19h2v1h-2z"
          />
        </g>
        <g
          v-else-if="['calendar', 'photo', 'note'].includes(motion)"
          class="token"
        >
          <path d="M10 20h12v9H10z" />
          <path fill="#fff3d3" d="M11 21h10v7H11z" />
          <path fill="#ed596b" d="M11 21h10v2H11z" />
          <path
            v-if="motion === 'calendar'"
            fill="#318775"
            d="M13 25h2v1h1v-1h1v-1h2v1h-1v1h-1v1h-3v-1h-1z"
          />
          <path
            v-else-if="motion === 'photo'"
            fill="#62996a"
            d="M12 27v-1h2v-2h2v1h2v1h2v1z"
          />
          <path v-else d="M13 24h6v1h-6zM13 26h4v1h-4z" />
        </g>
        <g
          v-else-if="carry || mail"
          class="letter"
          @pointerdown="mail && $event.stopPropagation()"
          @click="mail && ($event.stopPropagation(), $emit('read'))"
        >
          <g transform="translate(8 20)">
            <path v-for="[k, d] in pixel.mail" :fill="palette[k]" :d="d" />
          </g>
        </g>
        <g v-else-if="work" class="keyboard">
          <path fill="#30233a" d="M5 24h22v1h1v2h1v3h-1v1H4v-1H3v-3h1v-2h1z" />
          <path fill="#9285bc" d="M6 25h20v1h1v2h1v2H4v-2h1v-2h1z" />
          <path
            v-for="i in 7"
            :transform="'translate(' + (i * 3 + 2) + ' 0)'"
            fill="#fff6ec"
            d="M1 25h2v1H1zM0 27h2v1H0z"
          />
          <path fill="#ffd495" d="M11 29h10v1H11z" />
          <path class="press" fill="#fe8267" d="M10 26h4v2h-4z" />
          <path class="press second" fill="#fe8267" d="M18 26h4v2h-4z" />
        </g>
        <g v-else-if="play">
          <path d="M10 22h12v6H10z" />
          <path fill="#eee4ff" d="M11 23h10v4H11z" />
          <path d="M12 24h3v1h-3zM13 23h1v3h-1z" />
          <path fill="#ec5559" d="M18 24h2v2h-2z" />
        </g>
      </Transition>
      <g v-for="x in [6, 20]" :transform="'translate(' + x + ' 24)'">
        <g
          v-if="duet && (x === 20) === (guest || inverted)"
          transform="translate(3 2)"
        >
          <g class="forearm">
            <rect x="-2.25" y="-1" width="4.5" height="1.13" fill="#332137" />
            <rect
              x="-1.35"
              y="-1"
              width="2.7"
              height="1.13"
              :fill="palette.c"
            />
          </g>
        </g>
        <g class="paw" :class="{ right: x === 20 }">
          <path v-for="[k, d] in pixel.paw" :fill="palette[k]" :d="d" />
        </g>
      </g>
      <path
        v-if="happy && !hug"
        class="love"
        fill="#ff486a"
        d="M13 2h2v1h2V2h2v3h-1v1h-1v1h-2V6h-1V5h-1z"
      />
      <path
        v-else-if="sleep && !duet"
        class="love"
        d="M24 2h5v2h-2v1h-1v1h3v1h-5V5h1V4h2V3h-3z"
      />
    </g>
    <Transition name="prop">
      <g v-if="motion === 'ticket'" class="stub">
        <path fill="#372748" d="M6 20h20v3h-1v2h1v4H6v-4h1v-2H6z" />
        <path fill="#ffcf73" d="M7 21h18v1h-1v4h1v2H7v-2h1v-4H7z" />
        <path
          fill="#f46c69"
          d="M10 23h2v1h1v-1h2v2h-1v1h-1v1h-1v-1h-1v-1h-1zM17 23h3v1h-3zM17 25h3v1h-3zM21 21h1v2h-1zM21 24h1v1h-1zM21 26h1v2h-1z"
        />
      </g>
      <g v-else-if="motion === 'yarn'" class="wool">
        <path
          fill="#452038"
          d="M4 20h5v1h1v1h1v5h-1v1H9v1H4v-1H3v-1H2v-5h1v-1h1z"
        />
        <path fill="#fa668d" d="M4 21h5v1h1v5H9v1H4v-1H3v-5h1z" />
        <path
          fill="#ffc0ba"
          d="M4 23h2v-1h2v1H6v1H4zM4 26h2v-1h2v-1h2v1H8v1H6v1H4z"
        />
      </g>
      <g
        v-else-if="
          motion === 'stars' || motion === 'pounce' || motion === 'highfive'
        "
        :class="motion === 'pounce' ? 'firefly' : 'spark'"
      >
        <path
          v-for="x in motion === 'stars' ? [0, 12, 23] : [0]"
          :transform="
            'translate(' +
            x +
            ' ' +
            (motion === 'highfive' ? 13 : x === 12 ? 0 : 5) +
            ')'
          "
          fill="#ffd65f"
          stroke="#7f4b36"
          stroke-width=".45"
          d="M2 0h1v2h2v1H3v2H2V3H0V2h2z"
        />
      </g>
    </Transition>
  </svg>
</template>
<style scoped>
svg {
  overflow: visible;
  image-rendering: pixelated;
}
.body,
.head,
.ear,
.eyes,
.tail,
.paw {
  transform-box: fill-box;
  transform-origin: center bottom;
}
.head {
  animation: breathe 3s ease-in-out infinite;
}
.eyes {
  transform-origin: center;
  animation: blink 4.6s infinite;
}
.tail {
  transform-origin: 10% 90%;
  animation: sway 2s ease-in-out infinite alternate;
}

.work .paw {
  animation: typeKey 0.56s infinite;
  --reach: 2px;
}
.work .right {
  --reach: -2px;
  animation-delay: -0.28s;
}
.keyboard .press {
  animation: pressKey 0.56s infinite;
}
.keyboard .second {
  animation-delay: -0.28s;
}
@keyframes typeKey {
  0%,
  100% {
    transform: translate(var(--reach), -4px);
  }
  34%,
  48% {
    transform: translate(var(--reach), 0);
  }
  75% {
    transform: translate(var(--reach), -3px);
  }
}
@keyframes pressKey {
  0%,
  22%,
  65%,
  100% {
    opacity: 0;
  }
  32%,
  50% {
    opacity: 1;
  }
}
.play .paw,
.carry .paw {
  animation: tap 0.44s infinite alternate;
}
.play .right,
.carry .right {
  animation-delay: -0.44s;
}
.sleep .head {
  animation: nap 4s infinite;
}
.play .head {
  animation: sway 0.65s infinite alternate;
}
.guest .body {
  animation: arrive 1s ease-out;
}
.guest .right {
  animation: wave 0.5s 5 alternate;
}
.happy .body {
  animation: bounce 0.5s 3;
}
.love {
  animation: float 1.2s infinite;
}
@keyframes breathe {
  50% {
    transform: translateY(-1px);
  }
}
@keyframes blink {
  0%,
  94%,
  100% {
    transform: scaleY(1);
  }
  96%,
  98% {
    transform: scaleY(0.08);
  }
}
@keyframes sway {
  from {
    transform: rotate(-9deg);
  }
  to {
    transform: rotate(10deg);
  }
}
@keyframes tap {
  to {
    transform: translateY(-2px);
  }
}
@keyframes nap {
  0%,
  100% {
    transform: translateY(1px) rotate(6deg);
  }
  50% {
    transform: translateY(2px) rotate(9deg);
  }
}
@keyframes wave {
  to {
    transform: translate(3px, -5px) rotate(32deg);
  }
}
@keyframes bounce {
  50% {
    transform: translateY(-2px);
  }
}
@keyframes float {
  to {
    transform: translateY(-2px);
    opacity: 0.2;
  }
}
@keyframes arrive {
  from {
    transform: translateX(11px);
    opacity: 0;
  }
}
.token,
.letter {
  transform-box: fill-box;
  transform-origin: center;
}
.token,
.delivering .letter {
  animation: present 0.6s ease-in-out 3 alternate;
}
.hugging .paw {
  animation: embrace 0.75s ease-in-out infinite alternate;
}
.hugging .right {
  animation-name: embraceRight;
}
.waving .right {
  animation: hello 0.4s ease-in-out 6 alternate;
}
.stretching .body {
  animation: stretch 2.8s ease-in-out;
  transform-origin: bottom center;
}
.prop-leave-active {
  animation: none !important;
  pointer-events: none;
}
.prop-enter-active,
.prop-leave-active {
  transition: opacity 0.16s ease;
}
.prop-enter-from,
.prop-leave-to {
  opacity: 0;
}
@keyframes present {
  to {
    transform: translateY(-1px) rotate(-5deg);
  }
}
@keyframes embrace {
  to {
    transform: translate(3px, -1px) rotate(22deg);
  }
}
@keyframes embraceRight {
  to {
    transform: translate(-3px, -1px) rotate(-22deg);
  }
}
@keyframes hello {
  from {
    transform: translate(2px, -3px);
  }
  to {
    transform: translate(4px, -6px) rotate(36deg);
  }
}
@keyframes stretch {
  45% {
    transform: scale(1.08, 0.84);
  }
  75% {
    transform: scale(0.94, 1.04);
  }
}
.body,
.head,
.tail,
.eyes,
.paw,
.love,
.token,
.letter {
  animation-timing-function: steps(5, end) !important;
}
.quarter .features {
  transform: translate(-2px, 0) scaleX(0.93);
}
.quarter .head {
  translate: -1px 1px;
}
.turnSteps {
  animation: pivot 0.23s steps(3) infinite alternate;
}
@keyframes pivot {
  to {
    translate: 0 -1.2px;
  }
}
.lying .head {
  animation: settle 3.8s steps(9) both !important;
}
.lying .chest,
.lying .collar {
  animation: tuck 3.8s steps(8) both;
}
.lying .paw {
  animation: reachOut 3.8s steps(6) both;
}
.lying .tail {
  animation: lowerTail 3.8s steps(8) both;
}
@keyframes settle {
  0%,
  100% {
    transform: none;
  }
  16%,
  78% {
    transform: translateY(5.5px) rotate(-3deg);
  }
  45% {
    transform: translateY(5px) rotate(-2deg);
  }
}
@keyframes tuck {
  0%,
  100% {
    translate: 0;
  }
  15%,
  82% {
    translate: 0 3px;
    opacity: 0;
  }
}
@keyframes reachOut {
  0%,
  100% {
    transform: none;
  }
  12%,
  82% {
    transform: translateY(1px) scale(1.3, 1.1);
  }
}
@keyframes lowerTail {
  18%,
  82% {
    transform: rotate(40deg) translate(-1px, 1px);
  }
}
@media (prefers-reduced-motion: no-preference) {
  .stub,
  .wool {
    transform-box: fill-box;
    transform-origin: center;
  }
  .stub {
    animation: offer 1.4s ease-in-out infinite;
  }
  @keyframes offer {
    50% {
      transform: translateY(-2px) rotate(-5deg);
    }
  }
  .wool {
    animation: roll 2s 0.35s ease-in-out alternate 2 both;
  }
  @keyframes roll {
    0% {
      transform: translate(-23px, -6px) rotate(-310deg) scale(0.55);
      opacity: 0;
    }
    22% {
      opacity: 1;
    }
    40% {
      transform: translate(-13px, 0) rotate(-175deg);
    }
    61% {
      transform: translate(-8px, -4px) rotate(-105deg);
    }
    90%,
    100% {
      transform: none;
    }
  }
  .spark {
    animation: glimmer 1.1s infinite alternate;
  }
  @keyframes glimmer {
    from {
      opacity: 0.2;
      translate: 0 2px;
    }
    to {
      opacity: 1;
      translate: 0 -2px;
    }
  }
  .firefly {
    animation: chase 2.2s ease-in-out 2;
  }
  @keyframes chase {
    0%,
    100% {
      translate: 23px 11px;
    }
    50% {
      translate: 0 16px;
    }
    75% {
      translate: 6px 1px;
    }
  }
  .pounce .body {
    animation: leap 2.2s ease-in-out 2;
  }
  @keyframes leap {
    25% {
      transform: scaleY(0.88);
    }
    49% {
      transform: translate(-3px, -2px) rotate(-7deg);
    }
    60% {
      transform: scaleY(0.93);
    }
  }
  .groom .head {
    animation: wash 1s ease-in-out 4;
  }
  @keyframes wash {
    50% {
      transform: translateY(2px) rotate(9deg);
    }
  }
  .groom .right {
    animation: lick 1s ease-in-out 4;
  }
  @keyframes lick {
    35%,
    70% {
      transform: translate(-3px, -7px) rotate(-30deg);
    }
  }
  .highfive .paw:not(.right) {
    animation: tapPaw 1.8s 0.5s ease-in-out 2 !important;
  }
  @keyframes tapPaw {
    50%,
    62% {
      transform: translate(-8px, -10px) rotate(-30deg);
    }
  }
  .stars .head {
    animation: lookUp 2.1s ease-in-out 2;
  }
  @keyframes lookUp {
    50% {
      transform: translateY(-1px) rotate(-6deg);
    }
  }
}
.stride {
  display: none;
}
.sleep :is(.chest, .collar) {
  display: none;
}
.sleep .head {
  translate: 0 5px;
}
.sleep .paw {
  translate: 0 1px;
}
.sleep .tail {
  animation: none;
  transform: rotate(29deg);
}
.lying .loaf {
  animation: loafSettle 3.8s steps(5) both;
}
@keyframes loafSettle {
  0%,
  100% {
    opacity: 0;
  }
  14%,
  81% {
    opacity: 1;
  }
}

.watching:not(.work, .sleep, .happy) .head {
  animation: noticeGuest 2.8s steps(5) both;
}
@keyframes noticeGuest {
  0%,
  38%,
  100% {
    transform: none;
  }
  52%,
  82% {
    transform: translate(-1px, 1px) rotate(-7deg);
  }
}
.watching .features {
  animation: glance 2.8s steps(2) both;
}
@keyframes glance {
  0%,
  36%,
  100% {
    translate: 0;
  }
  45%,
  84% {
    translate: -2px;
  }
}
.happy:not(.hugging) .head {
  animation: nuzzle 1.15s steps(8) both;
}
@keyframes nuzzle {
  25% {
    transform: translateY(1px) rotate(-7deg);
  }
  65% {
    transform: translateY(1px) rotate(7deg);
  }
}

/* Motion stays inside the anchored SVG. A right-edge window mirrors the wrapper. */
.togetherPose {
  --toward: -1;
  --step: -1;
  --near: 0px;
  --height: 0px;
  --incline: 5deg;
  --gaze: 1.5px;
  --arm: 0;
  --elbow: 0deg;
  --raise: 0px;
  --extend: 0px;
}
.togetherPose.guest {
  --step: 1;
}
.togetherPose.lookRight {
  --toward: 1;
}
.togetherPose .body {
  translate: calc(var(--step) * var(--near)) 0;
  transition: translate 0.37s cubic-bezier(0.25, 0.72, 0.23, 1);
}
.togetherPose .head {
  animation: none;
  transform: translate(calc(var(--toward) * var(--near) * 0.24), var(--height))
    rotate(calc(var(--toward) * var(--incline)));
  transition: transform 0.31s ease-in-out;
}
.togetherPose .features {
  translate: calc(var(--toward) * var(--gaze)) 0;
  transition: translate 0.18s;
}
.togetherPose .paw {
  animation: none;
  transition: transform 0.24s ease-in-out;
}
.togetherPose.lookRight .paw.right,
.togetherPose:not(.lookRight) .paw:not(.right) {
  transform: translate(calc(var(--toward) * var(--extend)), var(--raise))
    rotate(calc(var(--toward) * 20deg));
}
.togetherPose[data-pose="bow"] {
  --height: 2.4px;
  --incline: 8deg;
}
.togetherPose[data-pose="offer"] {
  --near: 1.5px;
  --extend: 3px;
  --arm: 6;
  --elbow: 35deg;
  --raise: -5px;
}
.togetherPose[data-pose="meet"] {
  --near: 2px;
  --extend: 5px;
  --arm: 8;
  --elbow: 43deg;
  --raise: -6px;
  --incline: 1deg;
}
.togetherPose[data-pose="lean"] {
  --near: 2.55px;
  --height: 1.4px;
  --incline: 6deg;
  --gaze: 0.4px;
}
.togetherPose[data-pose="smile"] {
  --near: 1px;
  --incline: 2deg;
  --gaze: 0.5px;
}
.togetherPose[data-pose="doze"] {
  --near: 2.2px;
  --incline: 3deg;
  --gaze: 0px;
}
.togetherPose.sleep .head {
  translate: 0 5px;
  transition:
    translate 0.42s,
    transform 0.4s;
  animation: breatheTogether 2.4s ease-in-out infinite alternate;
}
@keyframes breatheTogether {
  from {
    transform: translateY(-0.45px) rotate(calc(var(--toward) * 6deg));
  }
  to {
    transform: translateY(0.25px) rotate(calc(var(--toward) * 8deg));
  }
}
.forearm {
  transform-origin: 0 0;
  transform: rotate(calc(var(--toward) * var(--elbow))) scaleY(var(--arm));
  transition: transform 0.24s ease-in-out;
}
.togetherPose.sleep .tail {
  transform: rotate(8deg);
}
.togetherPose.sleep .paw {
  translate: 0 0;
}
.togetherPose .head {
  transition:
    translate 0.42s,
    transform 0.31s ease-in-out;
}
.togetherPose[data-pose="wind"] {
  --raise: -3px;
  --extend: -1px;
  --height: 2px;
}
.togetherPose[data-pose="bat"] {
  --arm: 4.7;
  --elbow: 78deg;
  --raise: -1px;
  --extend: 4px;
  --height: 1px;
  --near: 1px;
  --incline: 8deg;
}
.togetherPose[data-pose="catch"] {
  --extend: 2px;
  --height: 2px;
  --near: 1px;
}
.togetherPose[data-pose="ready"],
.togetherPose[data-pose="watch"] {
  --height: 1px;
  --gaze: 2px;
  --incline: 9deg;
}
.togetherPose[data-pose="reach"] {
  --extend: 5px;
  --arm: 10.5;
  --elbow: 32deg;
  --raise: -9px;
  --height: -1px;
  --incline: -4deg;
  --near: 1px;
}
.togetherPose[data-pose="high"] {
  --height: -1px;
  --gaze: 2px;
  --incline: -6deg;
}
.togetherPose[data-pose="blink"] {
  --height: 2px;
  --incline: -3deg;
}
</style>
