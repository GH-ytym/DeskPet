import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

const asset = new URL('../apps/desktop/assets/thread.glb', import.meta.url)
const bytes = readFileSync(asset)

test('Thread ships as one GLB 2.0 within the desktop budget', () => {
  assert.ok(bytes.length <= 16 * 1024 ** 2, `thread.glb: ${bytes.length} bytes exceeds 16 MiB`)
  assert.equal(bytes.toString('ascii', 0, 4), 'glTF')
  assert.equal(bytes.readUInt32LE(4), 2)
  assert.equal(bytes.readUInt32LE(8), bytes.length)
  assert.equal(bytes.toString('ascii', 16, 20), 'JSON')
  const end = 20 + bytes.readUInt32LE(12)
  const { buffers, images = [] } = JSON.parse(bytes.toString('utf8', 20, end))
  for (const { uri } of [...buffers, ...images]) {
    assert.ok(
      !uri || uri.startsWith('data:'),
      'External dependencies cannot ship in the GLB bundle',
    )
  }
  assert.equal(bytes.toString('ascii', end + 4, end + 8), 'BIN\0')
  assert.equal(end + 8 + bytes.readUInt32LE(end), bytes.length)
})

test('Three.js loads finite geometry and a usable companion rig', async () => {
  const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
  const driven = new Set()
  const fibers = new Map()
  scene.updateMatrixWorld(true)
  scene.traverse((mesh) => {
    if (!mesh.isMesh) return
    const { attributes, index } = mesh.geometry
    const { position, skinIndex, skinWeight } = attributes
    assert.ok(position.count > 0 && position.itemSize === 3, mesh.name)
    for (const [name, attr] of Object.entries(attributes)) {
      const label = mesh.name + '.' + name
      assert.equal(attr.count, position.count, label)
      assert.ok(attr.array.every(Number.isFinite), label)
    }
    if (index)
      assert.ok(
        index.array.every((v) => v < position.count),
        mesh.name,
      )
    if (mesh.name.startsWith('Pile')) {
      assert.ok(mesh.isSkinnedMesh && attributes.color && attributes.normal, mesh.name)
      assert.equal(index.count % 9, 0, mesh.name + ': incomplete three-triangle ribbon')
      fibers.set(mesh.name, index.count / 9)
    }
    if (!mesh.isSkinnedMesh) return

    const { bones, boneInverses } = mesh.skeleton
    assert.equal(skinIndex.itemSize, 4, mesh.name)
    assert.equal(skinWeight.itemSize, 4, mesh.name)
    assert.equal(boneInverses.length, bones.length, mesh.name)
    for (const [i, bone] of bones.entries()) {
      // In the exported rest pose the skin must not displace its mesh.
      const bind = bone.matrixWorld.clone().multiply(boneInverses[i])
      assert.ok(
        bind.elements.every((v, k) => Math.abs(v - mesh.matrixWorld.elements[k]) < 1e-4),
        `${mesh.name}: invalid inverse bind for ${bone.name}`,
      )
    }
    for (let i = 0; i < position.count; i++) {
      let sum = 0
      for (let j = 0; j < 4; j++) {
        const bone = bones[skinIndex.getComponent(i, j)]
        const weight = skinWeight.getComponent(i, j)
        if (!bone?.isBone || weight < 0) assert.fail(`${mesh.name}: bad joint at vertex ${i}`)
        if (weight > 0) driven.add(bone.name)
        sum += weight
      }
      if (Math.abs(sum - 1) > 1e-4) assert.fail(`${mesh.name}: weight sum ${sum} at vertex ${i}`)
    }
  })

  // Check individual regions, not just overall file size: the dense plume can
  // otherwise conceal an accidentally stripped facial or ear groom.
  const minimum = { Cheeks: 12000, Plume: 10000, Belly: 3000, PawL: 500, PawR: 500 }
  for (const [region, count] of Object.entries(minimum)) {
    assert.ok(fibers.get('Pile_' + region) >= count, 'Sparse or missing groom: ' + region)
  }
  const skinned = scene.getObjectsByProperty('isSkinnedMesh', true)
  for (const side of ['L', 'R']) {
    assert.ok(fibers.get('Pile_Ear_cup_' + side) >= 1200, 'Missing ear groom: ' + side)
    // A detached highlight would float over the fur when the pupil retracts.
    for (const [part, joint] of [
      ['Iris', 'Eye' + side],
      ['Catchlight', 'Eye' + side],
      ['Laugh', 'Lid' + side],
      ['Brow', 'Head'],
    ]) {
      const meshes = skinned.filter((m) => m.name.startsWith(part + '_' + side))
      assert.ok(meshes.length, part + '_' + side)
      for (const mesh of meshes) {
        const { skinIndex, skinWeight } = mesh.geometry.attributes
        const expected = mesh.skeleton.bones.findIndex((bone) => bone.name === joint)
        for (let i = 0; i < skinIndex.count; i++) {
          assert.equal(skinIndex.getX(i), expected, mesh.name)
          assert.equal(skinWeight.getX(i), 1, mesh.name)
        }
      }
    }
  }

  // Only the controls used by companion.ts are mandatory; other details are free to evolve.
  const required = ['Spine', 'Head', 'Mouth', 'Ribbon', 'Tail0', 'Tail1', 'Tail2', 'Tail3']
  for (const part of ['Eye', 'Lid', 'Ear', 'Arm', 'Wrist', 'Foot'])
    required.push(part + 'L', part + 'R')
  for (const name of required) assert.ok(driven.has(name), 'Missing or unweighted control: ' + name)
})
