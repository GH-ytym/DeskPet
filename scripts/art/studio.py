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


def animate(rig):
    """A four-second take with a readable greeting between two idle holds."""
    for frame in range(1, 98, 3):
        phase = (frame-1)*pi/48
        blend = min(1., max(0., min(frame-28, 76-frame)/13))
        hello = blend*blend*(3-2*blend)
        wave = sin((frame-43)*pi/11)*hello
        poses = rig.pose.bones

        def key(name, rotation=(0., 0., 0.), translation=(0., 0., 0.)):
            b = poses[name]
            b.rotation_mode = 'XYZ'
            b.rotation_euler = rotation
            b.location = translation
            b.keyframe_insert(data_path='rotation_euler', frame=frame)
            b.keyframe_insert(data_path='location', frame=frame)

        key('Spine', (.022*sin(phase)-.034*hello, 0, .019*sin(phase)))
        key('Head', (.023*sin(phase-.5)-.077*hello, .172*hello,
                     -.31+.092*sin(phase-.6)-.058*hello), (0, 0, .046*hello))
        key('Mouth', translation=(0, -.177*hello, 0))
        key('EyeL', translation=(0, .20*hello, 0))
        key('LidL', translation=(0, -.14*hello, 0))
        key('EarL', (0, -.115*wave, 0))
        key('ArmL', (-1.01*hello, 0, -.778*hello-.108*wave),
            (-.06*hello, -.093*hello, .016*hello))
        key('ArmR', (-.25*hello, .11*hello, 0))
        # Keep the wrist aligned with the lens without rotating the entire forearm.
        pad = Euler((-2.27*hello, -.32*hello-.275*wave, -.56*hello)).to_quaternion()
        local = poses['ArmL'].rotation_euler.to_quaternion().inverted() @ pad
        key('WristL', local.to_euler())
        for i in range(4):
            key('Tail'+str(i), (.043*sin(phase-(i+2)*.52), 0, .023*sin(phase-i*.6)))
    rig.animation_data.action.name = 'Thread | Tap to say hello'
    for label, frame in [('Rest', 1), ('High five', 49), ('Rest', 79)]:
        bpy.context.scene.timeline_markers.new(label, frame=frame)


def setup(scene, rig, source, materials):
    for key in ('Knit', 'Piping', 'Thread', 'Embroidery'):
        fabric(materials[key])
    rig.show_in_front = False
    scene.render.fps = 24
    scene.frame_end = 96
    animate(rig)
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
