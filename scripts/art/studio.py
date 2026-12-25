"""Blender-only authoring scene. All stage objects are created after GLB export."""
from math import pi, sin
import bpy
from mathutils import Euler, Vector


def fabric(mat):
    # Bake-free micro loops for the close-up only; desktop keeps the modeled ribbing.
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    coords = nodes.new('ShaderNodeTexCoord')
    coords.location = -900, -340
    grain = nodes.new('ShaderNodeTexNoise')
    grain.location = -670, -340
    grain.inputs['Scale'].default_value = 184
    grain.inputs['Detail'].default_value = 2
    bump = nodes.new('ShaderNodeBump')
    bump.location = -366, -340
    bump.inputs['Strength'].default_value = .39
    bump.inputs['Distance'].default_value = .005
    links.new(coords.outputs['Object'], grain.inputs['Vector'])
    links.new(grain.outputs['Fac'], bump.inputs['Height'])
    links.new(bump.outputs['Normal'], nodes['Principled BSDF'].inputs['Normal'])


def setup(scene, rig, source, materials):
    for key in ('Knit', 'Piping', 'Thread', 'Embroidery'):
        fabric(materials[key])
    rig.show_in_front = False
    scene.render.fps = 24
    scene.frame_end = 96
    for f in range(1, 98, 6):
        phase = (f-1)*pi/48
        for i, name in enumerate(['Spine', 'Head', 'Tail0', 'Tail1', 'Tail2', 'Tail3']):
            b = rig.pose.bones[name]
            b.rotation_mode = 'XYZ'
            b.rotation_euler.x = (.024 if i < 2 else .059)*sin(phase-i*.52)
            b.rotation_euler.z = (-.283 if i == 1 else 0.) + (.16 if i == 1 else .028)*sin(phase-i*.6)
            b.keyframe_insert(data_path='rotation_euler', frame=f)
    rig.animation_data.action.name = 'Quiet afternoon'
    scene.frame_set(1)

    stage = bpy.data.collections.new('04 | Portrait studio')
    scene.collection.children.link(stage)
    target = Vector((0, .33, 1.311))

    def place(name, data, position):
        obj = bpy.data.objects.new(name, data)
        stage.objects.link(obj)
        obj.location = position
        obj.rotation_euler = (target-obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    lens = bpy.data.cameras.new('Thread portrait')
    lens.type = 'ORTHO'
    lens.ortho_scale = 4.12
    scene.camera = place('Portrait', lens, (-5.84, -7.48, 2.97))

    def softbox(label, position, size, watts, color):
        lamp = bpy.data.lights.new(label, 'AREA')
        lamp.shape = 'DISK'
        lamp.energy = watts
        lamp.size = size
        lamp.color = color
        place(label, lamp, position)

    softbox('Pearl key', (-4, -4.5, 6.8), 4., 720, (1, .87, .75))
    softbox('Sky fill', (3, -4, 3.9), 4., 382, (.8, .9, 1))
    softbox('Peach rim', (1, 3, 5.3), 3., 950, (1, .71, .46))
    softbox('Eye light', (-1, -3.8, 3.3), 1.2, 46, (1, .92, .86))

    plane = bpy.data.meshes.new('Seamless matte')
    plane.from_pydata([(-80,-80,0), (80,-80,0), (80,80,0), (-80,80,0)], [], [(0, 1, 2, 3)])
    matte = bpy.data.materials.new('Sage paper')
    matte.diffuse_color = (.215, .42, .389, 1)
    plane.materials.append(matte)
    stage.objects.link(bpy.data.objects.new('Seamless matte', plane))
    stage.hide_viewport = True

    scene.world = bpy.data.worlds.new('Daylight')
    scene.world.color = (.41, .39, .37)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 48
    scene.cycles.max_bounces = 6
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1280
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            space = area.spaces.active
            space.shading.color_type = 'VERTEX'
            space.overlay.show_overlays = False
            space.region_3d.view_location = target
            space.region_3d.view_distance = 5
            space.region_3d.view_rotation = Euler((1.46, 0, -.62)).to_quaternion()
    bpy.context.view_layer.objects.active = rig
    bpy.ops.wm.save_as_mainfile(filepath=str(source/'thread.blend'), compress=True)
