import {
  DirectionalLight,
  HemisphereLight,
  OrthographicCamera,
  Scene,
  WebGLRenderer,
  Object3D,
  SkinnedMesh,
  MeshStandardMaterial,
} from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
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
  const { Spine, Head, Ribbon } = joints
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
    look = 0
  let blinkAt = performance.now() + 2100
  canvas.addEventListener('webglcontextlost', () => {
    host.dataset.render = 'atlas'
  })
  canvas.addEventListener('webglcontextrestored', () => {
    host.dataset.render = 'rig'
  })
  renderer.render(world, camera)
  host.append(canvas)
  host.dataset.render = 'rig'
  return (direction: number, distance: number, speed: number, carry: boolean, lean: number) => {
    const now = performance.now()
    const mode = host.className
    const active = mode && mode !== 'sleep'
    if (now - last < (active || run + lift + joy + Math.abs(rate) > 0.05 ? 14 : 46)) return
    const dt = Math.min(0.08, (now - last) / 1000)
    last = now
    const motion = !reduced.matches
    const smooth = (a: number, b: number, k = 10) => b + (a - b) * exp(-dt * k)
    const t = motion ? now / 1000 : 0
    run = smooth(run, motion ? speed : 0, 16)
    nap = smooth(nap, +(mode === 'sleep'), 5)
    lift = smooth(lift, +(mode === 'drag'))
    joy = smooth(joy, +(mode === 'happy'))
    hold = smooth(hold, +carry)
    look = smooth(look, lean * lift, 8)
    const target = direction * (0.59 + run * 0.55 + nap * 0.16)
    // Critically damped yaw, never mirror or restart a take when changing sides.
    const delta = yaw - target,
      v = rate + 14 * delta
    yaw = target + (delta + v * dt) * exp(-14 * dt)
    rate = (rate - v * 14 * dt) * exp(-14 * dt)
    model.rotation.y = yaw
    if (speed > 0) step = (distance * 2 * PI) / 130
    const stride = sin(step) * run,
      bounce = (1 - cos(2 * step)) * 0.068 * run
    const breath = sin(2.45 * t) * 0.019
    model.position.y = bounce + joy * (0.06 + 0.055 * sin(11 * t))
    model.scale.y = 1 + breath - 0.19 * nap + 0.07 * lift
    Spine.rotation.x = rest + 0.19 * run + 0.19 * nap - 0.04 * joy
    Spine.rotation.z = 0.095 * stride
    Spine.rotation.y = look * 0.26 + 0.04 * stride
    Head.position.z = 0.79 - 0.235 * nap
    Head.rotation.x =
      -0.12 * run + 0.14 * nap + breath * 1.7 - 0.09 * joy + 0.08 * hold * sin(t * 8)
    Head.rotation.y = 0.063 * sin(1.79 * t) + 0.24 * nap + 0.16 * joy - 0.14 * look
    Head.rotation.z = -yaw * 0.43 + 0.09 * sin(t * 1.25) * (1 - nap) + rate * 0.018
    if (now > blinkAt + 190) blinkAt = now + 2400 + Math.random() * 3200
    const blink = motion ? Math.max(0, 1 - Math.abs(now - blinkAt - 95) / 95) : 0
    for (const s of [-1, 1]) {
      const l = s < 0 ? 'L' : 'R'
      joints['Eye' + l].scale.z = 1 - 0.82 * Math.max(nap, blink, joy)
      const closed = Math.max(nap, joy) > 0.71
      joints['Eye' + l].position.y = closed ? -0.48 : -0.678
      joints['Lid' + l].position.y = closed ? -0.69 : -0.55
      joints['Ear' + l].rotation.y =
        s * (0.32 * nap + 0.11 * stride + 0.09 * joy * sin(14 * t) + 0.033 * sin(3 * t + s))
      const foot = joints['Foot' + l]
      foot.rotation.x = -s * stride * 0.88 + 0.55 * lift - 0.25 * nap
      foot.position.z = 0.05 + Math.max(0, s * cos(step)) * 0.17 * run - 0.1 * lift
      const arm = joints['Arm' + l]
      arm.rotation.x = s * 0.78 * stride * (1 - hold) - 0.64 * hold - 0.35 * joy + 0.44 * lift
      arm.rotation.y = s * (0.26 * hold - 0.42 * joy - 0.29 * lift)
    }
    Ribbon.rotation.y = 0.14 * sin(4 * t) + 0.31 * run + 0.08 * stride
    for (let i = 0; i < 4; i++) {
      const b = joints['Tail' + i]
      b.rotation.x =
        0.053 * sin(t * 2.45 - i * 0.64) -
        0.085 * run +
        0.052 * run * sin(step * 2 - i * 0.81) -
        0.1 * nap
      b.rotation.z = 0.066 * sin(t * 1.84 - i * 0.55) - 0.009 * rate
    }
    renderer.render(world, camera)
    return true
  }
}
