import { ref, watch, type ComputedRef } from "vue";

// Times are relative to the visitor arriving. A single clock keeps both cats in sync.
type Beat = [number, string, string, string?];
const greet: Beat[] = [
  [2150, "look", "bow"],
  [2590, "bow", "look"],
  [2990, "look", "offer"],
  [3420, "meet", "meet", "spark"],
  [3910, "smile", "smile"],
];
const scenes: Record<string, Beat[]> = {
  cuddle: [
    [4380, "offer", "look"],
    [4950, "meet", "meet", "spark"],
    [5550, "smile", "lean"],
    [6570, "lean", "lean", "heart"],
    [7660, "smile", "smile"],
  ],
  yarn: [
    [4330, "watch", "wind", "ballLeft"],
    [4820, "ready", "bat", "rollRight"],
    [5410, "bat", "watch", "rollLeft"],
    [6000, "watch", "bat", "rollRight"],
    [6590, "bat", "ready", "rollLeft"],
    [7180, "watch", "catch", "ballLeft"],
    [7650, "smile", "bow"],
  ],
  glow: [
    [4300, "look", "high", "flyLeft"],
    [4900, "high", "reach", "flyRight"],
    [5660, "reach", "high", "flyBack"],
    [6420, "high", "reach", "flyUp"],
    [7080, "blink", "blink", "twinkle"],
    [7600, "smile", "smile"],
  ],
  nap: [
    [4400, "lean", "smile"],
    [4900, "doze", "lean"],
    [5460, "doze", "doze", "dream"],
    [7250, "lean", "doze"],
    [7730, "smile", "lean"],
  ],
};
const part: Beat[] = [
  [8090, "lean", "smile"],
  [8480, "lean", "lean", "heart"],
  [9160, "smile", "lean"],
  [9570, "look", "smile"],
  [9980, "look", "offer"],
  [10450, "offer", "look"],
  [10950, "smile", "bow"],
  [11460, "", "", ""],
];
const idle: Beat = [0, "", "", ""];
export function useDuet(
  present: ComputedRef<boolean>,
  allowed: ComputedRef<boolean>,
  requested: ComputedRef<string>,
  record: (scene: string) => void,
) {
  const beat = ref<Beat>(idle),
    story = ref(""),
    bounce = ref(false);
  let next = 0,
    timer: ReturnType<typeof setTimeout>,
    reaction: ReturnType<typeof setTimeout>;
  const names = ["yarn", "glow", "nap"];
  // An interrupted visit stays interrupted until a new cat actually arrives.
  watch(present, (arrived, _, cleanup) => {
    if (!arrived || !allowed.value) return;
    const name = Object.hasOwn(scenes, requested.value)
      ? requested.value
      : names[next++ % names.length];
    story.value = name;
    const script = [...greet, ...scenes[name], ...part];
    const start = performance.now() - 890;
    let n = 0,
      saved = false;
    function stop() {
      clearTimeout(timer);
      clearTimeout(reaction);
      beat.value = idle;
      story.value = "";
      bounce.value = false;
    }
    const unwatch = watch(allowed, (ok) => {
      if (!ok) stop();
    });
    cleanup(() => {
      unwatch();
      stop();
    });
    function step() {
      if (!allowed.value || !present.value || !story.value) return stop();
      const elapsed = performance.now() - start;
      while (n < script.length && script[n][0] <= elapsed)
        beat.value = script[n++];
      if (!saved && elapsed >= 8480) {
        saved = true;
        record(name);
      }
      if (n < script.length)
        timer = setTimeout(step, Math.max(1, script[n][0] - elapsed));
    }
    step();
  });
  function join() {
    if (!story.value || bounce.value || !beat.value[3]) return;
    bounce.value = true;
    reaction = setTimeout(() => (bounce.value = false), 530);
  }
  return { story, beat, bounce, join };
}
