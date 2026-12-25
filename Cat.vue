<script setup>
import { computed, ref } from "vue";
const p = defineProps({
  pink: Boolean,
  state: String,
  carry: Boolean,
  guest: Boolean,
  motion: String,
});
const joy = ref(false),
  happy = computed(() => joy.value || p.motion === "petting"),
  work = computed(() => ["办公", "学习", "编程", "专注"].includes(p.state)),
  sleep = computed(() => ["发呆", "离开"].includes(p.state));
let timer;
function pet() {
  joy.value = true;
  clearTimeout(timer);
  timer = setTimeout(() => (joy.value = false), 1800);
}
</script>
<template>
  <svg
    viewBox="0 0 150 142"
    @click="!motion && pet()"
    :class="{
      happy,
      work,
      sleep,
      carry,
      guest,
      play: ['娱乐', '游戏'].includes(state),
    }"
    xmlns="http://www.w3.org/2000/svg"
  >
    <ellipse cx="75" cy="130" rx="53" ry="7" fill="#594267" opacity=".14" />
    <g
      :fill="pink ? '#ffb477' : '#aaa2ed'"
      stroke="#412d46"
      stroke-width="3.3"
      stroke-linejoin="round"
      stroke-linecap="round"
      class="body"
    >
      <g class="tail">
        <path
          d="M104 108Q126 117 128 94C128 78 146 78 145 96Q143 132 101 124Z"
        />
        <path d="M130 94Q136 91 143 96" fill="none" />
      </g>
      <path d="M47 80Q24 127 53 128H97Q124 128 103 80" />
      <ellipse cx="75" cy="111" rx="23" ry="16" fill="#fff1da" stroke="none" />
      <g class="head">
        <g class="ear">
          <path d="M24 58L27 23Q28 14 37 19L63 38" />
          <path d="M34 46L35 29L49 38" stroke="none" fill="#ffdfca" />
        </g>
        <g transform="translate(150 0) scale(-1 1)">
          <g class="ear">
            <path d="M24 58L27 23Q28 14 37 19L63 38" />
            <path d="M34 46L35 29L49 38" stroke="none" fill="#ffdfca" />
          </g>
        </g>
        <path
          d="M43 37Q75 22 107 37L121 46C147 84 117 99 75 99S3 84 29 46"
          stroke="none"
        />
        <path
          d="M51 34Q75 24 99 34M25 52C6 86 37 99 75 99S144 86 125 52"
          fill="none"
        />
        <path
          d="M62 33L64 40M75 31V42M88 33L86 40"
          opacity=".38"
          stroke-width="5"
        />
        <ellipse cx="75" cy="79" rx="24" ry="14" fill="#fff2dc" stroke="none" />
        <g v-if="!happy && !sleep" class="eyes" fill="#40243b" stroke="none">
          <g v-for="x in [49, 101]" :transform="'translate(' + x + ' 64)'">
            <ellipse rx="6" ry="8" />
            <circle cx="-2" cy="-3" r="2.4" fill="white" />
          </g>
        </g>
        <path
          v-else
          :d="
            happy
              ? 'M42 65Q49 53 56 65M94 65Q101 53 108 65'
              : 'M42 63Q49 70 56 63M94 63Q101 70 108 63'
          "
          fill="none"
        />
        <path d="M66 76Q70 83 75 76Q80 83 84 76M73 72H77" fill="none" />
        <path d="M32 74H41M109 74H118" stroke="#f38484" stroke-width="7" />
        <path
          d="M16 64L27 67M15 77L26 76M134 64L123 67M135 77L124 76"
          stroke-width="2"
        />
      </g>
      <g v-if="carry">
        <rect x="42" y="91" width="66" height="36" rx="5" fill="#ffefcf" />
        <path d="M44 94L75 114L106 94" fill="none" />
      </g>
      <g v-else-if="work">
        <path d="M37 112H113L124 129H26Z" fill="#fff" />
        <path d="M42 119H109" stroke-dasharray="5 5" />
      </g>
      <g v-else-if="play">
        <rect x="44" y="100" width="62" height="25" rx="10" fill="#fff" />
        <path d="M58 112H68M63 107V117M90 111H91" />
      </g>
      <path
        v-else
        d="M75 119L66 111C60 103 71 99 75 105C80 99 90 103 84 111Z"
        fill="#ff676d"
        stroke-width="2"
      />
      <ellipse class="paw" cx="45" cy="116" rx="12" ry="10" />
      <ellipse class="paw right" cx="105" cy="116" rx="12" ry="10" />
      <path
        v-if="happy"
        class="love"
        d="M75 25L64 14C58 5 70 1 75 8C80 1 92 5 86 14Z"
        fill="#ff646e"
        stroke-width="2"
      />
      <text
        v-else-if="sleep"
        x="106"
        y="25"
        stroke="none"
        fill="#52416d"
        font-size="18"
        class="love"
      >
        Zz
      </text>
    </g>
  </svg>
</template>
<style scoped>
svg {
  overflow: visible;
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
.ear {
  animation: twitch 5s infinite;
}
.work .paw,
.play .paw,
.carry .paw {
  animation: tap 0.44s infinite alternate;
}
.work .right,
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
    transform: translateY(-3px) rotate(2deg);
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
@keyframes twitch {
  80%,
  92% {
    transform: rotate(0);
  }
  86% {
    transform: rotate(-10deg);
  }
}
@keyframes tap {
  to {
    transform: translateY(-10px);
  }
}
@keyframes nap {
  0%,
  100% {
    transform: translateY(7px) rotate(6deg);
  }
  50% {
    transform: translateY(12px) rotate(9deg);
  }
}
@keyframes wave {
  to {
    transform: translate(14px, -23px) rotate(32deg);
  }
}
@keyframes bounce {
  50% {
    transform: translateY(-8px);
  }
}
@keyframes float {
  to {
    transform: translateY(-12px);
    opacity: 0.2;
  }
}
@keyframes arrive {
  from {
    transform: translateX(55px);
    opacity: 0;
  }
}
</style>
