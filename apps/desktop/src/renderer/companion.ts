import {
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Euler,
  Quaternion,
  Scene,
  WebGLRenderer,
  Object3D,
  SkinnedMesh,
  MeshStandardMaterial,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { neutral, type Expression } from './play-motion'
import bytes from '../../assets/thread.glb'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const { sin, cos, exp, PI } = Math

// Blender keeps every stitch editable. Batch siblings only when their skin, bind pose,
// transform and material match; vertex colors and joint weights stay intact.
function prepareCoat(model: Object3D) {
  const batches = new Map<MeshStandardMaterial, SkinnedMesh[]>()
  model.traverse((mesh) => {
    if (!(mesh instanceof SkinnedMesh) || !(mesh.material instanceof MeshStandardMaterial)) return
    const parts = batches.get(mesh.material) ?? []
    parts.push(mesh)
    batches.set(mesh.material, parts)
  })
  for (const [mat, meshes] of batches) {
    if (mat.name === 'Velvet') {
      // The smooth custom normals already face out of the coat on both ribbon sides.
      // Standard double-sided shading would create black spikes on the back faces.
      mat.onBeforeCompile = (shader) => {
        const hook = '#include <normal_fragment_begin>'
        shader.fragmentShader = shader.fragmentShader.replace(
          hook,
          hook + '\nnormal *= faceDirection;',
        )
      }
    }
    const first = meshes[0]
    if (
      meshes.length < 2 ||
      !meshes.every(
        (m) =>
          m.parent === first.parent &&
          m.skeleton === first.skeleton &&
          m.bindMatrix.equals(first.bindMatrix) &&
          m.matrix.equals(first.matrix),
      )
    )
      continue
    const merged = mergeGeometries(meshes.map((m) => m.geometry))
    if (!merged) continue
    for (const part of meshes) {
      part.geometry.dispose()
      if (part !== first) part.removeFromParent()
    }
    first.geometry = merged
  }
}

// Absolute headings put the plume alongside the cheek, then across the paws.
// Convert to local rotations so each segment can ease from its own live sway.
function foldedTail(side: number) {
  let parent = new Quaternion()
  return [
    [1.32, -0.2],
    [2.33, 0.34],
    [3.1, 0.69],
    [4.2, 1.28],
  ].map(([azimuth, pitch]) => {
    const facing = new Quaternion().setFromEuler(new Euler(-pitch, 0, side * azimuth, 'ZYX'))
    const local = parent.invert().multiply(facing)
    parent = facing
    return local
  })
}
const tuckLeft = foldedTail(1),
  tuckRight = foldedTail(-1)

// The canvas is decorative. The smaller parent remains the physical hit target.
export async function companion(host: HTMLElement) {
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  renderer.setSize(600, 352, false)
  const world = new Scene()
  const camera = new OrthographicCamera(-3.3, 3.3, 1.94, -1.94, 0.01, 30)
  camera.position.set(0, 2.56, 10)
  camera.lookAt(0, 1.46, 0)
  const light = (color: number, power: number, x: number, y: number, z: number) => {
    const l = new DirectionalLight(color, power)
    l.position.set(x, y, z)
    world.add(l)
  }
  world.add(new HemisphereLight(0xfff8ef, 0xfbd7d1, 1.46))
  light(0xfff4ed, 1.77, -4, 6, 4)
  light(0xffe4be, 2.18, 3, 3, -4)
  light(0xfffaff, 0.68, 3, 1, 4)
  const { scene: model } = await new GLTFLoader().parseAsync(bytes.slice().buffer, '')
  prepareCoat(model)
  world.add(model)
  const joints: Record<string, Object3D> = {}
  model.traverse((node) => {
    if (node.type === 'Bone') joints[node.name] = node
    node.frustumCulled = false
  })
  const { Spine, Head, Ribbon, Mouth } = joints
  const palm = new Quaternion(),
    palmAngle = new Euler(),
    forearm = new Quaternion()
  let waveStart = 0,
    greeted = false,
    liftedAt = 0,
    heldLastFrame = false
  const rest = Spine.rotation.x
  let last = 0,
    yaw = 0.58,
    rate = 0,
    run = 0,
    nap = 0,
    lift = 0,
    joy = 0,
    hold = 0,
    step = 0,
    aim = 0,
    pitch = 0,
    look = 0
  let blinkAt = performance.now() + 2100,
    staticPose = ''
  canvas.addEventListener('webglcontextlost', () => {
    host.dataset.render = 'atlas'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    staticPose = ''
    host.dataset.render = 'rig'
  })
  renderer.render(world, camera)
  host.append(canvas)
  host.dataset.render = 'rig'
  return (
    direction: number,
    distance: number,
    speed: number,
    carry: boolean,
    lean: number,
    cue: { glance: number; balance: number; bow: number; luck: boolean; sweep: number },
    play: Expression = neutral,
  ) => {
    const now = performance.now()
    const mode = host.className
    const active = (mode && mode !== 'sleep') || (play.kind && play.kind !== 'nap')
    if (now - last < (active || run + lift + joy + Math.abs(rate) > 0.05 ? 14 : 46)) return
    const motion = !reduced.matches
    const key = motion
      ? ''
      : mode + ':' + direction + ':' + carry + ':' + play.kind + ':' + play.reach
    if (key && key === staticPose) return
    staticPose = key
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    const smooth = (a: number, b: number, k = 10) => (motion ? b + (a - b) * exp(-dt * k) : b)
    const t = motion ? now / 1000 : 0
    run = smooth(run, motion ? speed : 0, 16)
    nap = smooth(nap, +(mode === 'sleep'), 5)
    const pickedUp = mode === 'drag'
    if (pickedUp && !heldLastFrame) liftedAt = now
    heldLastFrame = pickedUp
    lift = smooth(lift, +pickedUp, 12)
    // A short alternating paddle eases into a relaxed hang. A change of
    // direction wakes the feet again without restarting the whole pose.
    const age = (now - liftedAt) / 1000
    const paddle = motion ? lift * Math.min(1, 0.12 + 0.88 * exp(-1.35 * age) + Math.abs(look)) : 0
    const kick = paddle * sin(12 * age)
    const paw = paddle * sin(12 * age - 0.95)
    if (mode === 'happy' && !greeted) waveStart = now
    greeted = mode === 'happy'
    joy = smooth(joy, +greeted, 12)
    const wave = motion ? Math.sin(Math.max(0, (now - waveStart) / 1000 - 0.18) * 11) * joy : 0
    hold = smooth(hold, +carry)
    look = smooth(look, motion ? lean * lift : 0, 8)
    aim = smooth(aim, play.gaze, 10)
    pitch = smooth(pitch, play.pitch, 11)
    const target =
      direction * (0.59 + run * 0.55 - nap * 0.3 - 0.08 * joy) * (1 - Math.abs(aim) * 0.92) +
      aim * 0.68 +
      0.16 * cue.glance -
      0.42 * cue.sweep
    // Critically damped yaw, never mirror or restart a take when changing sides.
    const delta = yaw - target,
      v = rate + 14 * delta
    yaw = target + (delta + v * dt) * exp(-14 * dt)
    rate = (rate - v * 14 * dt) * exp(-14 * dt)
    if (!motion) {
      yaw = target
      rate = 0
    }
    model.rotation.y = yaw * (1 - 0.46 * lift) + play.turn * direction
    // Swing around the grip at the top of the head rather than the feet.
    model.rotation.z = -0.22 * look + 0.045 * kick
    model.position.x = 2.2 * sin(model.rotation.z)
    if (speed > 0) step = (distance * 2 * PI) / 130
    const stride = sin(step) * run,
      bounce = (1 - cos(2 * step)) * 0.068 * run
    const breath = sin(2.45 * t) * 0.019
    model.position.y = bounce + 0.042 * joy + 0.026 * wave
    model.scale.x = 1 + play.crouch * 0.06 - lift * 0.035
    model.scale.y = 1 + breath - 0.16 * nap + 0.07 * lift - 0.15 * play.crouch
    Spine.rotation.x =
      rest + 0.19 * run + 0.035 * nap - 0.04 * joy + cue.bow * (cue.luck ? 0.2 : 0.12)
    Spine.rotation.z = 0.095 * stride + 0.09 * play.tilt
    Spine.rotation.y = look * 0.26 + 0.04 * stride
    Head.position.z = 0.79 - 0.199 * nap + 0.046 * joy
    Head.rotation.x =
      -0.12 * run + 0.058 * nap + breath * 1.7 - 0.09 * joy + 0.08 * hold * sin(t * 8)
    Head.rotation.y = 0.063 * sin(1.79 * t) + direction * (-0.19 * nap + 0.183 * joy) - 0.14 * look
    Head.rotation.z =
      -yaw * 0.43 +
      0.09 * sin(t * 1.25) * (1 - nap) +
      rate * 0.018 +
      0.18 * cue.glance +
      0.32 * cue.sweep
    Head.rotation.y += 0.14 * cue.balance + 0.18 * play.tilt
    Head.rotation.x += 0.09 * cue.bow - 0.21 * pitch
    Head.rotation.z += 0.26 * aim + 0.08 * paw
    Head.rotation.x -= 0.13 * lift
    Mouth.position.y = -0.694 - 0.177 * joy
    Mouth.scale.z = 0.3 + 0.7 * joy
    if (now > blinkAt + 190) blinkAt = now + 2400 + Math.random() * 3200
    const blink = motion ? Math.max(0, 1 - Math.abs(now - blinkAt - 95) / 95) : 0
    for (const s of [-1, 1]) {
      const l = s < 0 ? 'L' : 'R'
      const near = s === -direction
      const salute = near ? joy : 0
      const eyelid = Math.max(Math.min(1, nap * 1.68), blink, salute, play.close)
      joints['Eye' + l].scale.z = 1 - 0.84 * eyelid
      const closed = eyelid > 0.76
      joints['Eye' + l].position.y = closed ? -0.48 : -0.678
      joints['Lid' + l].position.y = closed ? -0.69 : -0.55
      joints['Ear' + l].rotation.y =
        s *
        (0.32 * nap +
          0.19 * play.wag * sin(t * 16 + s) +
          0.12 * paw +
          0.11 * stride +
          0.09 * joy * sin(14 * t) +
          0.033 * sin(3 * t + s))
      const foot = joints['Foot' + l]
      foot.rotation.x =
        -s * stride * 0.69 + 0.34 * lift + s * 0.56 * kick - 0.25 * nap + 0.44 * play.reach
      foot.position.z =
        0.05 + Math.max(0, s * cos(step)) * 0.17 * run - 0.075 * lift + 0.065 * s * kick
      const arm = joints['Arm' + l]
      const wrist = joints['Wrist' + l]
      // Roll the pad towards the viewer independently of the shoulder.
      arm.position.set(s * (0.43 + 0.06 * salute), -0.19 - 0.093 * salute, 0.57 + 0.016 * salute)
      arm.rotation.set(
        s * 0.719 * stride * (1 - hold) -
          0.6 * hold -
          0.25 * joy +
          0.18 * lift -
          s * 0.52 * paw -
          0.76 * salute -
          0.13 * nap -
          s * 0.33 * cue.balance -
          0.52 * cue.bow -
          1.02 * play.reach,
        s * (0.26 * hold - 0.29 * lift + 0.11 * (joy - salute)),
        s *
          (0.778 * salute +
            0.51 * play.reach +
            0.46 * lift +
            s * 0.18 * kick +
            (near ? 0.108 * wave : 0)),
        'ZYX',
      )
      palm.setFromEuler(palmAngle.set(-2.27, s * (0.32 + 0.275 * wave), s * 0.39, 'ZYX'))
      forearm.copy(arm.quaternion).invert().multiply(palm)
      wrist.quaternion.identity().slerp(forearm, Math.max(salute, play.reach * 0.84))
    }
    Ribbon.rotation.y =
      0.22 * look +
      0.12 * paw +
      0.1 * sin(4 * t) +
      0.2 * run +
      0.08 * stride +
      (cue.luck ? 0.33 * cue.bow : 0)
    for (let i = 0; i < 4; i++) {
      const b = joints['Tail' + i]
      const bend =
        0.053 * sin(t * 2.45 - i * 0.64) - 0.085 * run + 0.052 * run * sin(step * 2 - i * 0.81)
      b.rotation.set(
        bend,
        0,
        0.066 * sin(t * 1.84 - i * 0.55) -
          0.009 * rate +
          0.06 * paddle * sin(9 * age - i * 0.75) +
          0.22 * cue.sweep +
          play.wag * 0.105 * sin(t * 11 - i * 0.83),
      )
      b.quaternion.slerp(direction > 0 ? tuckLeft[i] : tuckRight[i], nap)
    }
    renderer.render(world, camera)
    return true
  }
}
