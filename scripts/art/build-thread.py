"""Blender 4.5 LTS: build Thread's bind pose, desktop asset and editable idle take."""
from math import sin, cos, pi, exp
from pathlib import Path
import bpy
from mathutils import Vector, Euler

root = Path(__file__).resolve().parents[2]
source = root / 'art/blender'
source.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
link = scene.collection.objects.link
data = bpy.data.armatures.new('Thread')
rig = bpy.data.objects.new('ThreadRig', data)
link(rig)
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
for s, suffix in [(-1,'L'), (1,'R')]:
    bone('Ear'+suffix, (.59*s, 0, 2.08), 'Head')
    bone('Lid'+suffix, (.37*s, -.63, 1.67), 'Head')
    bone('Eye'+suffix, (.37*s, -.758, 1.67), 'Head')
    bone('Arm'+suffix, (.43*s, -.19, .93))
    bone('Foot'+suffix, (.30*s, .01, .41))
bpy.ops.object.mode_set(mode='OBJECT')
data.display_type = 'STICK'
rig.hide_set(True)

palette = dict(honey='D68A4E', butter='FFE0A4', milk='FFF4DA', pink='FF967F',
               rose='FFAF93', cocoa='9E5434', ink='412129', ruby='DB392D',
               scarlet='FF5941', gold='FFBD46', shine='FFFFFF')
materials = {}
for name, color in palette.items():
    mat = materials[name] = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    rgba = [pow(int(color[i:i+2],16)/255, 2.2) for i in (0,2,4)] + [1]
    mat.diffuse_color = shader.inputs['Base Color'].default_value = rgba
    shader.inputs['Roughness'].default_value = .22 if name == 'ink' else .79
    if name == 'shine':
        shader.inputs['Emission Color'].default_value = rgba
        shader.inputs['Emission Strength'].default_value = .7

def surface(label, joint, color, point, rows=14, cols=24):
    verts, faces = [], []
    for j in range(rows+1):
        for i in range(cols):
            verts.append(point(j/rows, 2*pi*i/cols))
            if j:
                k = (j-1)*cols+i
                n = (j-1)*cols+(i+1)%cols
                faces.append((k,n,n+cols,k+cols))
    mesh = bpy.data.meshes.new(label)
    mesh.from_pydata(verts, [], faces)
    obj = bpy.data.objects.new(label, mesh)
    link(obj)
    mesh.materials.append(materials[color])
    for p in mesh.polygons:
        p.use_smooth = True
    if joint:
        obj.vertex_groups.new(name=joint).add(list(range(len(verts))),1,'REPLACE')
    else:
        for i in range(4):
            group = obj.vertex_groups.new(name='Tail'+str(i))
            for j in range(rows+1):
                w = max(0, 1-abs(i-min(3, j/rows*3.65)))
                if w:
                    group.add(list(range(j*cols,(j+1)*cols)),w,'REPLACE')
    obj.parent = rig
    obj.modifiers.new('Skin','ARMATURE').object = rig
    return obj

def oval(name, joint, color, pos, scale, tilt=(0,0,0), taper=0, flatten=1, res=10):
    matrix = Euler(tilt).to_matrix()
    def shape(t,a):
        z = -cos(pi*t)
        r = sin(pi*t)**flatten*(1-taper*z)
        return Vector(pos) + matrix @ Vector((scale[0]*r*cos(a),scale[1]*r*sin(a),scale[2]*z))
    surface(name,joint,color,shape,res,res*2)

oval('Haunch','Spine','butter',(0,.06,.622),(.623,.54,.58),taper=.20,res=20)
oval('Bib','Spine','milk',(0,-.284,.598),(.475,.27,.48),taper=.12,res=16)
oval('Cheeks','Head','butter',(0,-.075,1.73),(.95,.73,.685),taper=.116,flatten=.85,res=32)
oval('Muzzle','Head','milk',(0,-.643,1.466),(.54,.181,.264),res=20)
oval('Nose','Head','ink',(0,-.835,1.59),(.083,.046,.054),taper=-.29)
oval('Dew','Head','shine',(-.02,-.878,1.61),(.021,.009,.009))
for s,l in [(-1,'L'), (1,'R')]:
    ear = 'Ear'+l
    oval('Shell'+l,ear,'honey',(.688*s,.006,2.224),(.315,.20,.365),(0,.56*s,0),res=18)
    oval('Conch'+l,ear,'pink',(.694*s,-.106,2.24),(.216,.125,.245),(0,.56*s,0),res=16)
    oval('Puff'+l,ear,'milk',(.669*s,-.225,2.205),(.112,.049,.089))
    def lid(t,a):
        x = (t-.5)*.196
        return (.37*s+x, -.66+x*.32*s+.019*cos(a), 1.65+.046*sin(pi*t)+.019*sin(a))
    surface('Lash'+l,'Lid'+l,'ink',lid,18,10)
    eye = 'Eye'+l
    oval('Glass'+l,eye,'ink',(.37*s,-.751,1.67),(.092,.063,.114),(0,0,.31*s),res=16)
    oval('Glint'+l,eye,'shine',(.37*s-.017,-.81,1.711),(.028,.014,.028))
    oval('Spark'+l,eye,'milk',(.37*s+.032,-.812,1.631),(.012,.009,.012))
    oval('Rouge'+l,'Head','rose',(.584*s,-.653,1.535),(.133,.035,.062),(0,0,.50*s))
    def lip(t,a):
        return (s*.147*t,-.833+.033*t*t+.016*cos(a),1.55-.053*sin(pi*t)-.016*sin(a)*s)
    surface('Smile'+l,'Head','ink',lip,14,10)
    oval('Sleeve'+l,'Arm'+l,'honey',(.472*s,-.322,.764),(.158,.175,.29),(-.58,-.18*s,0))
    oval('Mitten'+l,'Arm'+l,'cocoa',(.43*s,-.44,.622),(.17,.176,.183))
    oval('Boot'+l,'Foot'+l,'cocoa',(.305*s,-.195,.186),(.245,.347,.19),(.03,0,s*.16),res=16)
    oval('Pad'+l,'Foot'+l,'rose',(.339*s,-.445,.109),(.115,.091,.067))
for i in range(3):
    oval('Cowlick','Head','butter',(-.115+i*.115,-.19,2.394-i*.028),(.091,.11,.235-i*.02),
         (-.24,-.91+i*.21,0),taper=.37)
for h,c in [(1.037,'ruby'),(1.119,'scarlet')]:
    oval('Cowl','Spine',c,(0,-.035,h),(.669,.603,.144),(.05,.058,0),res=20)
oval('Knot','Ribbon','ruby',(-.51,-.399,1.044),(.173,.135,.17))
for i in range(2):
    oval('Sash','Ribbon','scarlet' if i else 'ruby',(-.76,-.262,.873+i*.133),
         (.344,.078,.112),(.15,-.58+i*.46,-.33),taper=.13)
oval('Bell','Spine','gold',(0,-.633,.945),(.103,.082,.108))
oval('Chime','Spine','cocoa',(0,-.712,.927),(.022,.01,.027))

# Curved plume: continuous section frames and smooth two-joint weights.
def plume(t,a):
    a = -a
    angle = t*1.88-.27
    r = sin(pi*t)**.61*(.395+.391*t)
    return (r*cos(a), .26+1.34*(sin(angle)+sin(.27))-r*sin(a)*sin(angle),
            .53+1.54*(cos(.27)-cos(angle))+r*sin(a)*cos(angle))
tail = surface('Plume',None,'butter',plume,48,32)
tail.data.materials.append(materials['milk'])
tail.data.materials.append(materials['honey'])
for p in tail.data.polygons:
    u = (p.index//32+.5)/48 + .033*cos(p.index%32*pi/4)
    p.material_index = 1 if u>.72 else 2 if u<.43 else 0

def yarn(t,a):
    return (.028*cos(a),1.90+.41*t,2.01+.23*sin(t*pi*.94)+.065*t-.028*sin(a))
surface('Loose yarn','Tail3','ruby',yarn,22,10)

bpy.ops.export_scene.gltf(filepath=str(root/'apps/desktop/assets/thread.glb'),
                          export_animations=False, export_yup=True)
rig.hide_set(False)
rig.show_in_front = False
scene.render.fps = 24
scene.frame_end = 96
for f in range(1,98,6):
    phase = (f-1)*pi/48
    for i,name in enumerate(['Spine','Head','Tail0','Tail1','Tail2','Tail3']):
        b = rig.pose.bones[name]
        b.rotation_mode = 'XYZ'
        b.rotation_euler.x = (.024 if i<2 else .059)*sin(phase-i*.52)
        b.rotation_euler.z = (.16 if i==1 else .028)*sin(phase-i*.6)
        b.keyframe_insert(data_path='rotation_euler', frame=f)
rig.animation_data.action.name = 'Quiet afternoon'
scene.frame_set(1)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'MATERIAL'
        space.overlay.show_overlays = False
        space.region_3d.view_location = (0,.35,1.3)
        space.region_3d.view_distance = 5
        space.region_3d.view_rotation = Euler((1.46,0,-.62)).to_quaternion()
bpy.ops.wm.save_as_mainfile(filepath=str(source/'thread.blend'), compress=True)
