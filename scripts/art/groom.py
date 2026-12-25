"""Deterministic two-LOD grooming. Blender hair and GLB fibers share the same guides."""
import bpy
import numpy as np
from mathutils import Vector

rng = np.random.default_rng(4259)
coats = []


def unit(a):
    return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-7)


def attribute(mesh, name, colors):
    attr = mesh.color_attributes.new(name, 'BYTE_COLOR', 'POINT')
    rgba = np.ones((len(colors), 4), dtype='f')
    rgba[:, :3] = colors
    attr.data.foreach_set('color', rgba.ravel())
    mesh.color_attributes.active_color = attr


def group_weights(obj, ids, weights):
    for name, w in weights.items():
        group = obj.vertex_groups.new(name=name)
        # Batch roots with equal weights. Preserve the same blend up to each tip.
        bucket = np.rint(w*128).astype(int)
        for value in np.unique(bucket):
            if value > 0:
                group.add(ids[bucket == value].ravel().tolist(), value / 128, 'REPLACE')


def groom(obj, budget, style, weights):
    """Sample actual mesh triangles by area. A guide is (comb vector, length)."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    tris = np.array([t.vertices[:] for t in mesh.loop_triangles])
    xyz = np.array([v.co[:] for v in mesh.vertices])
    norms = np.array([v.normal[:] for v in mesh.vertices])
    colors = np.array([c.color[:3] for c in mesh.color_attributes.active_color.data])
    a, b, c = xyz[tris].transpose(1, 0, 2)
    area = np.linalg.norm(np.cross(b-a, c-a), axis=-1)
    directions, lengths = zip(*(style(Vector(p), Vector(n)) for p, n in zip(xyz, norms)))
    coats.append((obj.name, budget, tris, area / area.sum(), xyz, norms, colors, weights,
                  np.array(directions), np.array(lengths)))


def fibers(coat, high):
    name, budget, triangles, probability, xyz, normals, tint, groups, guides, lengths = coat
    count = budget * (12 if high else 1)
    tri = triangles[rng.choice(len(triangles), size=count, p=probability)]
    bary = rng.dirichlet([1, 1, 1], count)

    def sample(values):
        return np.einsum('ij,ij...->i...', bary, values[tri])

    p = sample(xyz)
    normal = unit(sample(normals))
    flow = sample(guides)
    tangent = unit(flow - normal * np.sum(flow*normal, axis=1, keepdims=True))
    side = unit(np.cross(normal, tangent))
    # Local waves keep tufts coherent; outlying guard hairs break up the outline.
    waves = np.sin(p[:, 0:1]*37 + p[:, 1:2]*26 + np.sin(p[:, 2:3]*36))
    tangent = unit(tangent + side*(waves*.26 + rng.normal(0, .155, (count, 1))))
    size = sample(lengths)[:, None]*rng.uniform(.64, 1.24, (count, 1))
    size *= np.where(rng.random((count, 1)) < .065, 1.22, 1.)
    sweep = tangent*size
    rise = normal*size*rng.uniform(.31, .60, (count, 1))
    color = sample(tint)*rng.uniform(.82, 1.11, (count, 1))
    start = p - normal*.0024
    mid = p + .44*sweep + .83*rise
    tip = p + sweep + rise
    if high:
        pts = np.stack((start, mid, tip), axis=1)
        shades = (.73, 1.01, 1.19)
    else:
        # Taper each ribbon, and bend its normal towards the underlying coat.
        width = np.clip(size*.078, .0019, .0076)
        across = unit(side + normal*rng.uniform(-.8, .8, (count, 1)))*width
        pts = np.stack((start-across, start+across, mid-across*.54, mid+across*.54, tip), axis=1)
        shades = (.76, .76, 1.01, 1.01, 1.18)
    n = pts.shape[1]
    ids = np.arange(n*count).reshape(count, n)
    mesh = bpy.data.meshes.new(name+' fibers')
    mesh.vertices.add(n*count)
    mesh.vertices.foreach_set('co', pts.astype('f').ravel())
    if high:
        edges = ids[:, [[0, 1], [1, 2]]].astype('i')
        mesh.edges.add(2*count)
        mesh.edges.foreach_set('vertices', edges.ravel())
        thick = rng.uniform(.00115, .00205, (count, 1))*np.clip(size/.055, .54, 1.25)
        radii = mesh.attributes.new('thickness', 'FLOAT', 'POINT')
        radii.data.foreach_set('value', (thick*[1., .76, .04]).astype('f').ravel())
        mesh.update()
    else:
        faces = ids[:, [[0, 2, 1], [1, 2, 3], [2, 4, 3]]].astype('i')
        mesh.loops.add(9*count)
        mesh.loops.foreach_set('vertex_index', faces.ravel())
        mesh.polygons.add(3*count)
        mesh.polygons.foreach_set('loop_start', np.arange(0, 9*count, 3, dtype='i'))
        mesh.polygons.foreach_set('use_smooth', np.ones(3*count, dtype=bool))
        mesh.update(calc_edges=True)
        soft = unit(normal + tangent*.16 + side*rng.normal(0, .11, (count, 1)))
        mesh.normals_split_custom_set_from_vertices(np.repeat(soft, n, 0).tolist())
    rgb = color[:, None, :]*np.array(shades)[None, :, None]
    attribute(mesh, 'Tint', np.clip(rgb.reshape(-1, 3), 0, 1))
    obj = bpy.data.objects.new(('Groom ' if high else 'Pile ')+name, mesh)
    group_weights(obj, ids, {joint: sample(w) for joint, w in groups.items()})
    return obj


def hair_nodes(material):
    """The mesh carries weights; convert its deformed edges into tapered render curves."""
    tree = bpy.data.node_groups.new('Thread | comb to velvet', 'GeometryNodeTree')
    tree.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    driver = tree.interface.new_socket(name='Guides', in_out='INPUT', socket_type='NodeSocketObject')

    def node(kind, x, y=0):
        item = tree.nodes.new(kind)
        item.location = x, y
        return item

    source = node('NodeGroupInput', -875)
    guides = node('GeometryNodeObjectInfo', -650)
    tree.links.new(source.outputs['Guides'], guides.inputs['Object'])
    convert = node('GeometryNodeMeshToCurve', -410)
    radius = node('GeometryNodeSetCurveRadius', 0)
    attr = node('GeometryNodeInputNamedAttribute', -235, -160)
    attr.data_type = 'FLOAT'
    attr.inputs['Name'].default_value = 'thickness'
    tree.links.new(attr.outputs['Attribute'], radius.inputs['Radius'])
    shader = node('GeometryNodeSetMaterial', 220)
    shader.inputs['Material'].default_value = material
    end = node('NodeGroupOutput', 440)
    tree.links.new(guides.outputs['Geometry'], convert.inputs['Mesh'])
    chain = [convert, radius, shader, end]
    for a, b in zip(chain, chain[1:]):
        tree.links.new(a.outputs[0], b.inputs[0])
    return tree, driver.identifier


def attach(rig, material, high=False):
    collection = bpy.data.collections.new('03 | Studio groom' if high else '02 | Desktop fibers')
    bpy.context.scene.collection.children.link(collection)
    if high:
        nodes, input_key = hair_nodes(material)
    for coat in coats:
        obj = fibers(coat, high)
        collection.objects.link(obj)
        obj.data.materials.append(material)
        obj.parent = rig
        obj.modifiers.new('Skin', 'ARMATURE').object = rig
        if high:
            # A mesh modifier can drop a curve-only result. Evaluate on a Hair Curves host.
            obj.hide_render = True
            curves = bpy.data.hair_curves.new(coat[0]+' velvet')
            curves.materials.append(material)
            hair = bpy.data.objects.new(curves.name, curves)
            collection.objects.link(hair)
            mod = hair.modifiers.new('Comb', 'NODES')
            mod.node_group = nodes
            mod[input_key] = obj
    print(collection.name, sum(c[1] for c in coats)*(12 if high else 1), flush=True)
    return collection
