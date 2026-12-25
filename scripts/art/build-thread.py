"""Blender 4.5 LTS. Thread / apricot velvet edition. See docs/art-direction.md."""
from math import sin, cos, pi, exp, sqrt, atan2
from pathlib import Path
import sys

import bpy
import numpy as np
from mathutils import Vector, Euler

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
import groom
import studio

root = Path(__file__).resolve().parents[2]
source = root / 'art/blender'
source.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
data = bpy.data.armatures.new('Thread')
rig = bpy.data.objects.new('ThreadRig', data)
scene.collection.objects.link(rig)
bpy.context.view_layer.objects.active = rig
bpy.ops.object.mode_set(mode='EDIT')


def bone(name, pos, parent='Spine'):
    b = data.edit_bones.new(name)
    b.head = pos
    b.tail = Vector(pos) + Vector((0, .16, 0))
    if parent:
        b.parent = data.edit_bones[parent]


bone('Spine', (0, 0, .36), None)
bone('Head', (0, -.08, 1.15))
bone('Ribbon', (-.48, -.27, 1.03))
for i in range(4):
    bone('Tail'+str(i), (0, .42 + i*.42, .44 + i*i*.09), 'Tail'+str(i-1) if i else 'Spine')
for s, suffix in [(-1, 'L'), (1, 'R')]:
    bone('Ear'+suffix, (.59*s, 0, 2.08), 'Head')
    bone('Lid'+suffix, (.37*s, -.63, 1.67), 'Head')
    bone('Eye'+suffix, (.37*s, -.758, 1.67), 'Head')
    bone('Arm'+suffix, (.43*s, -.19, .93))
    bone('Foot'+suffix, (.30*s, .01, .41))
bpy.ops.object.mode_set(mode='OBJECT')
data.display_type = 'STICK'
parts = bpy.data.collections.new('01 | Thread')
scene.collection.children.link(parts)
materials = {}


def rgb(code):
    return np.array([(int(code[i:i+2], 16)/255)**2.2 for i in (0, 2, 4)])


def mix(x, y, t):
    return x + (y-x)*max(0., min(1., t))


def smooth(x):
    x = max(0., min(1., x))
    return x*x*(3-2*x)


def paint(name, color=None, rough=.76, metal=0., sheen=0.):
    mat = materials[name] = bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = name != 'Velvet'
    nodes = mat.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    if color:
        rgba = [*rgb(color), 1.]
        mat.diffuse_color = shader.inputs['Base Color'].default_value = rgba
    else:
        attr = nodes.new('ShaderNodeAttribute')
        attr.attribute_name = 'Tint'
        attr.location = (-440, 200)
        mat.node_tree.links.new(attr.outputs['Color'], shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Sheen Weight'].default_value = sheen
    if name == 'Light':
        shader.inputs['Emission Color'].default_value = (1, .97, .91, 1)
        shader.inputs['Emission Strength'].default_value = .9
    if name == 'Iris':
        shader.inputs['Coat Weight'].default_value = .34
    return mat


paint('Velvet', sheen=.16)
paint('Knit', sheen=.18)
paint('Iris', rough=.29)
paint('Light', 'FFFCF3', .35)
paint('Espresso', '4C272A', .58)
paint('Brow', '9C5833')
paint('Nose', '5C3030', .42)
paint('Thread', 'D43439')
paint('Piping', 'FF7160')
paint('Sun', 'FFBB42', .34, .25)
paint('Embroidery', 'FFE3A5')
paint('Petal', 'F68580')



def surface(name, joint, coat, fn, rows=16, cols=32, fur=None, polish='Velvet'):
    """Latitudinal patches with welded poles. Color is baked before sampling the coat."""
    points, faces, colors, levels, prev = [], [], [], [], []
    for j in range(rows+1):
        t = j/rows
        pole = (Vector(fn(t, 0)) - Vector(fn(t, pi))).length < 1e-5
        ring = []
        for i in range(1 if pole else cols):
            a = 2*pi*i/cols
            p = Vector(fn(t, a))
            ring.append(len(points))
            points.append(p)
            levels.append(t)
            if callable(coat):
                colors.append(coat(p, t, a))
        if pole:
            ring *= cols
        if prev:
            for i in range(cols):
                face = tuple(dict.fromkeys([prev[i-1], prev[i], ring[i], ring[i-1]]))
                if len(face) > 2:
                    faces.append(face)
        prev = ring
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    parts.objects.link(obj)
    mesh.materials.append(materials[polish if colors else coat])
    if colors:
        groom.attribute(mesh, 'Tint', colors)
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    if joint:
        weights = {joint: np.ones(len(points))}
    else:
        u = np.minimum(3., np.array(levels)*3.65)
        weights = {'Tail'+str(i): np.maximum(0., 1.-abs(i-u)) for i in range(4)}
    groom.group_weights(obj, np.arange(len(points)), weights)
    obj.parent = rig
    obj.modifiers.new('Skin', 'ARMATURE').object = rig
    if fur:
        groom.groom(obj, *fur, weights)
    return obj


def oval(name, joint, coat, pos, scale, tilt=(0, 0, 0), taper=0., res=12, **kwargs):
    basis = Euler(tilt).to_matrix()

    def shape(t, a):
        z = -cos(pi*t)
        r = sin(pi*t)*(1-taper*z)
        return Vector(pos) + basis @ Vector((scale[0]*r*cos(a), scale[1]*r*sin(a), scale[2]*z))
    return surface(name, joint, coat, shape, res, res*2, **kwargs)


def stroke(name, joint, coat, path, radius, steps=14, sides=8, axis=(0, 1, 0), fur=None):
    """Round-ended piping / fur locks along a smooth path."""
    def shape(t, a):
        tangent = (Vector(path(t+.0001))-Vector(path(t-.0001))).normalized()
        u = tangent.cross(Vector(axis)).normalized()
        v = tangent.cross(u)
        r = radius(t) if callable(radius) else radius * max(0., sin(pi*t))**.28
        return Vector(path(t)) + r*(u*cos(a)+v*sin(a))
    surface(name, joint, coat, shape, steps, sides, fur=fur)


cream, snow, honey, ginger, caramel, chestnut = map(rgb, [
    'FFE3BB', 'FFF4DB', 'F8B36E', 'D78747', 'AB5832', '713628'])
rose, peach, inner = map(rgb, ['F96470', 'FFB18B', 'CD5857'])


def cloud(p, t, a):
    return mix(cream, snow, t)


# Pear-shaped belly with a curved cream bib, graduated sleeves and cocoa paws.
def belly(p, t, a):
    bib = smooth((-p.y-.18-.44*abs(p.x))/.115)
    return mix(mix(ginger, honey, .5+.4*t), snow, bib)*(.78+.22*sin(pi*t))


def down(p, n):
    return (p.x*.9, -.42, -1.), .048


oval('Belly', 'Spine', belly, (0, 0, .60), (.636, .583, .58), taper=.185, res=32, fur=(2850, down))
for s, l in [(-1, 'L'), (1, 'R')]:
    arm, foot = 'Arm'+l, 'Foot'+l
    def sleeve(p, t, a):
        return mix(mix(chestnut, caramel, 1.-t), honey, smooth((t-.40+.042*cos(a*5))/.18))

    oval('Paw'+l, arm, sleeve, (.465*s, -.405, .742), (.179, .182, .334),
         (-.72, .22*s, 0), taper=.15, res=22, fur=(640, down))
    oval('Boot'+l, foot, lambda p, t, a: mix(chestnut, ginger, t*.8),
         (.312*s, -.202, .19), (.243, .335, .20), (.07, 0, .17*s), res=20, fur=(630, down))
    oval('Bean'+l, foot, 'Petal', (.348*s, -.476, .114), (.096, .071, .064), (.52, 0, 0))
    for j in range(-1, 2):
        x = j*.079
        oval('Toe'+l, foot, 'Petal', (.352*s+x, -.548+.019*j*j, .195-.018*j*j),
             (.031, .027, .033), (.4, 0, 0), res=8)


# Facial landmarks share the same analytical surface, so details follow cheek volume.
def profile(z):
    h = (z-1.775)/.697
    return max(0, 1.-h*h)**.447*(1.-.128*h+.042*exp(-((h+.32)/.26)**2))


def snout(x, z):
    return .126*exp(-((abs(x)-.092)/.232)**2-((z-1.526)/.14)**2)


def front(x, z):
    return -.087-.736*sqrt(max(0, profile(z)**2-(x/.951)**2))-snout(x, z)


def head(t, a):
    z = 1.775-.697*cos(pi*t)
    r = profile(z) if 0 < t < 1 else 0.
    x = .951*r*cos(a)
    return x, -.087+.736*r*sin(a)-snout(x, z)*max(0, -sin(a))**3, z


def complexion(p, t, a):
    x, y, z = abs(p.x), p.y, p.z
    shade = mix(honey, cream, smooth((2.58-z)/.81))
    if y < 0:
        bib = 1.595+.041*exp(-((x-.135)/.13)**2)-.105*x-.18*exp(-((x-.43)/.19)**2)
        shade = mix(shade, snow, smooth((bib-z+.047)/.089))
        blush = exp(-((x-.617)/.163)**2-((z-1.553)/.089)**2)
        shade = mix(shade, rose, .91*blush)
        socket = exp(-((x-.388)/.176)**2-((z-1.735)/.19)**2)
        shade *= 1.-.31*socket
        stripe = exp(-((x-.23)/.061)**2-((z-2.255)/.168)**2)
        shade = mix(shade, snow, .63*stripe)
    return shade*(.79+.21*smooth((z-1.12)/.3))


def face_flow(p, n):
    x, y, z = p
    brow = smooth((z-1.86)/.43)
    fluffy = max(smooth((abs(x)-.65)/.21), smooth((y+.46)/.36), brow)
    return (x*1.8-.3*brow, .64, z-1.91+brow), .026+fluffy*(.055+.016*cos(19*z))


surface('Cheeks', 'Head', complexion, head, 72, 128, fur=(10200, face_flow))
for s, l in [(-1, 'L'), (1, 'R')]:
    # Closed cupped ear. First move outwards over the back, then roll into the bowl.
    ear = 'Ear'+l
    pivot = Vector((.697*s, -.017, 2.245))
    ear_basis = Euler((-.17, s*.49, s*.19)).to_matrix()

    def cup(t, a):
        r = sin(pi*t)
        x = r*cos(a)*.335*(1-.09*sin(a))
        y = .21*cos(pi*t)+.172*smooth((t-.678)/.25)
        z = r*sin(a)*.378
        return pivot + ear_basis @ Vector((x, y, z))

    def rim(p, t, a):
        coat = mix(caramel, ginger, .34+.61*t)
        coat = mix(coat, cream, smooth((t-.515)/.145))
        return mix(coat, mix(peach, inner, smooth((t-.72)/.20)), smooth((t-.674)/.062))

    def ear_flow(p, n):
        return (p.x-s*.59, .24, p.z-2.02), .017 if n.y < -.6 else .045

    surface('Ear cup '+l, ear, rim, cup, 36, 52, fur=(1000, ear_flow))
    for k in range(3):
        oval('Down '+l, ear, cloud, (s*(.675+.07*k), -.191, 2.24+.014*k),
             (.056, .05, .118-.015*k), (-.42, (.12+.38*k)*s, 0), taper=.43, res=10,
             fur=(90, lambda p, n: ((s*.48, -.42, 1.), .034)))

    # Round eyes, cocoa-to-amber iris, dark outer edge and two offset catchlights.
    x = .388*s
    z = 1.716
    y = front(x, z)-.012
    eye = 'Eye'+l
    axis = Euler((.02, 0, .33*s)).to_matrix()
    def glass(p, t, a):
        amber = exp(-((t-.271)/.113)**2)*smooth((-sin(a)-.28)/.54)
        return mix(rgb('301C25'), rgb('C76936'), amber)

    oval('Iris '+l, eye, glass, (x, y, z), (.137, .086, .166),
         (.02, 0, .33*s), res=24, polish='Iris')
    for i, (dx, dz, r) in enumerate([(-.044, .066, .035), (.047, -.043, .017)]):
        offset = axis @ Vector((dx, -.084 if i else -.075, dz))
        oval('Catchlight '+l, eye, 'Light', Vector((x, y, z))+offset, (r, .013, r),
             (.02, 0, .33*s), res=9)

    def arc(t):
        u = x + (t-.5)*.247
        h = 1.674+.080*sin(pi*t)
        return u, front(u, h)+.116, h
    stroke('Laugh '+l, 'Lid'+l, 'Espresso', arc, .024, steps=22)
    oval('Brow '+l, 'Head', 'Brow', (.415*s, front(.415, 1.991)-.016, 1.991),
         (.074, .019, .026), (-.32, .12*s, .355*s))
    for dx, dz in [(.61, 1.59), (.667, 1.568)]:
        oval('Freckle '+l, 'Head', 'Embroidery', (dx*s, front(dx, dz)-.012, dz),
             (.017, .012, .015), res=8)

    def smile(t):
        u = s*.149*t
        h = 1.535-.058*sin(pi*t)+.009*t
        return u, front(u, h)-.023, h
    stroke('Smile '+l, 'Head', 'Espresso', smile, lambda t: .019*sqrt(max(0., 1.-max(0, (t-.88)/.12)**2)), 20)

    # Tufts follow the outline instead of drawing lines on top of the cheeks.
    for i in range(3):
        oval('Flick '+l, 'Head', cloud, (s*(.874-i*.016), -.123, 1.662-i*.097),
             (.098, .14, .195), (.32, s*(1.66+i*.14), 0), taper=.47, res=12,
             fur=(170, lambda p, n: ((s, .21, -.34), .061)))

oval('Button nose', 'Head', 'Nose', (0, front(0, 1.575)-.018, 1.575),
     (.092, .056, .061), taper=-.37, res=16)
oval('Dew', 'Head', 'Light', (-.021, front(0, 1.575)-.067, 1.596), (.024, .009, .01))
for i in range(3):
    def tuft(t):
        return (-.154+.132*i+.064*sin(pi*t)-(.21-.027*i)*t*t,
                -.215+.12*t, 2.326+(.30-.032*i)*t)
    stroke('Quiff', 'Head', cloud, tuft, lambda t: .123*sin(pi*t)**.61*(1.32-t), 23, 16,
           fur=(230, lambda p, n: ((-.55, .18, .74), .052)))


# Double-knit neckerchief with scalloped edges, saddle stitches and a star charm.
def wrap(t, a):
    v = 2*pi*t
    r = 1.+.086*cos(v)+.008*sin(68*a)
    return .679*r*cos(a), -.032+.587*r*sin(a), 1.069+.13*sin(v)-.068*cos(a)+.038*sin(2*a)


def textile(p, t, a):
    light = .5+.28*sin(2*pi*t)+.12*cos(4*pi*t)+.1*sin(68*a)
    return mix(rgb('A81430'), rgb('FF5741'), light)


surface('Ribbed scarf', 'Spine', textile, wrap, 22, 210, polish='Knit')
for t0 in [.104, .875]:
    def welt(t):
        p = Vector(wrap(t0, 2*pi*t))
        return p.x*1.004, p.y*1.004, p.z
    stroke('Cord', 'Spine', 'Thread', welt, lambda t: .015, 120, 8, (0, 0, 1))
for j in range(3, 18):
    def stitch(t):
        p = Vector(wrap(.926+.039*t, pi+(j+.49+.29*t)*pi/19))
        p.y -= .006
        return p
    stroke('Saddle stitch', 'Spine', 'Embroidery', stitch, .009, 6, 6)
    def mirror(t):
        return Vector(wrap(.926+.039*t, pi+(j+.445-.29*t)*pi/19)) + Vector((0,-.006,0))
    stroke('Saddle stitch', 'Spine', 'Embroidery', mirror, .009, 6, 6)
for i in range(2):
    def sash(t, a):
        r = sin(pi*t)**.36
        return (-.525-.568*t+.125*i, -.419+.492*t+.061*r*sin(a),
                1.057+.089*sin(1.45*pi*t)-(.036+.334*i)*t+.119*r*cos(a))
    surface('Sash', 'Ribbon', 'Thread' if i else 'Piping', sash, 28, 14)
oval('Tie', 'Ribbon', 'Thread', (-.551, -.392, 1.074), (.16, .15, .155), res=20)
for i in [-1, 0, 1]:
    def twist(t):
        a = .26+2.73*t
        v = i*.31+.26*cos(a)
        return (-.551+.16*cos(a)*cos(v), -.392-.15*sin(a)*cos(v), 1.074+.155*sin(v))
    stroke('Gather', 'Ribbon', 'Piping', twist, .008, 24)
oval('Loop', 'Spine', 'Sun', (0, -.689, 1.003), (.047, .031, .078))


def star(t, a):
    r = .119*sin(pi*t)**.49*(1+.176*sin(5*a))
    return r*cos(a), -.704+.052*cos(pi*t), .902+r*sin(a)


surface('Keepsake', 'Spine', 'Sun', star, 14, 60)
oval('Star shine', 'Spine', 'Embroidery', (-.032, -.756, .943), (.014, .008, .02))

# Voluminous S plume with a warm, scalloped transition into the vanilla tip.
def plume(t, a):
    angle = t*2.18-.32
    r = sin(pi*t)**.58*(.431+.434*t)*(1.+.021*cos(10*a+4*t))
    return (r*cos(a), .256+1.28*(sin(angle)+sin(.32))+r*sin(a)*sin(angle),
            .52+1.42*(cos(.32)-cos(angle))-r*sin(a)*cos(angle))


def plume_color(p, t, a):
    u = t+.027*cos(7*a+2*t)+.011*cos(15*a+3*t)
    shade = mix(caramel, ginger, smooth((u-.19)/.29))
    shade = mix(shade, honey, smooth((u-.45)/.12))
    shade = mix(shade, snow, smooth((u-.63)/.11))
    return shade*(.91+.074*cos(10*a+3*t))


def plume_flow(p, n):
    theta = atan2(p.y-.66, 1.84-p.z)
    return (p.x*.45, cos(theta), sin(theta)), .113+.054*smooth((p.z-.24)/.9)


surface('Plume', None, plume_color, plume, 72, 74, fur=(8910, plume_flow))


def yarn(t):
    return (.036*sin(pi*t), 1.875+.586*t, 2.178+.333*sin(t*pi*1.22)+.038*t)


stroke('Tail thread', 'Tail3', 'Thread', yarn,
       lambda t: .031*(1-.38*t)*min(1., 14*(1-t)), 38, 10, (1, 0, 0))


desktop = groom.attach(rig, materials['Velvet'])
bpy.ops.export_scene.gltf(filepath=str(root/'apps/desktop/assets/thread.glb'),
                          export_animations=False, export_yup=True, export_vertex_color='ACTIVE')
if '--desktop-only' not in sys.argv:
    desktop.hide_render = True
    groom.attach(rig, materials['Velvet'], high=True).hide_viewport = True
    studio.setup(scene, rig, source, materials)
