"""Add a hinge pivot to the downloaded MacBook Pro 14-inch M5 GLB."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector


def world_vertices(obj):
    return [obj.matrix_world @ vertex.co for vertex in obj.data.vertices]


source, destination = (Path(path).resolve() for path in sys.argv[sys.argv.index("--") + 1:])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
bpy.context.view_layer.update()

source_root = bpy.data.objects["Macbook Pro 14-inch with M5 chip"]
base = bpy.data.objects["EhCmdLAMoLoXcIA"]
screen_assembly = bpy.data.objects["RcexTyyhpuJYATQ"]
case = bpy.data.objects["KjpcUkkMjGYeXkV"]
glass = bpy.data.objects["tfTbkkzhxqpKRgC"]

# The source has the open tilt baked into the vertices. Recover the tilt from
# the display plane, then align the closed front edge to the top of the deck.
panel_points = world_vertices(glass)
mean_y = sum(point.y for point in panel_points) / len(panel_points)
mean_z = sum(point.z for point in panel_points) / len(panel_points)
slope = (sum((point.z - mean_z) * (point.y - mean_y) for point in panel_points)
         / sum((point.z - mean_z) ** 2 for point in panel_points))
closing_rotation = math.pi / 2 + math.atan(slope)
rotation = Matrix.Rotation(closing_rotation, 3, "X")
base_points = [vertex for obj in base.children_recursive if obj.type == "MESH"
               for vertex in world_vertices(obj)]
base_front = min(point.y for point in base_points)
deck_top = max(point.z for point in base_points)

front_of_lid = [rotation @ point for point in world_vertices(case) if point.z > 0.16]
front_delta = base_front - min(point.y for point in front_of_lid)
deck_delta = deck_top + 0.00015 - min(point.z for point in front_of_lid)
sine = math.sin(closing_rotation)
gap = 1.0 - math.cos(closing_rotation)
pivot_y, pivot_z = Matrix(((gap, sine), (-sine, gap))).inverted() @ Vector((front_delta, deck_delta))

root = bpy.data.objects.new("MacBook", None)
bpy.context.collection.objects.link(root)
source_root.parent = root
hinge = bpy.data.objects.new("Lid", None)
bpy.context.collection.objects.link(hinge)
hinge.parent = root
hinge.location = (0, pivot_y, pivot_z)
hinge.rotation_euler.x = math.pi / 2 - closing_rotation
bpy.context.view_layer.update()

screen_world = screen_assembly.matrix_world.copy()
screen_assembly.parent = hinge
screen_assembly.matrix_world = screen_world

# The browser uses this empty's X/Y scale as the active display width/height.
# Its +Z axis faces the viewer after Blender's Y-up glTF conversion.
right = Vector((1, 0, 0))
up = Vector((0, slope, 1)).normalized()
back = up.cross(right)
horizontal = [point.dot(right) for point in panel_points]
vertical = [point.dot(up) for point in panel_points]
screen_width = max(horizontal) - min(horizontal)
screen_height = max(vertical) - min(vertical)
screen_center = (right * ((min(horizontal) + max(horizontal)) / 2)
                 + up * ((min(vertical) + max(vertical)) / 2)
                 + back * Vector((0, mean_y, mean_z)).dot(back))
anchor = bpy.data.objects.new("ScreenAnchor", None)
bpy.context.collection.objects.link(anchor)
anchor.parent = hinge
anchor.matrix_world = Matrix.Translation(screen_center) @ Matrix((
    right * screen_width, back, up * screen_height,
)).transposed().to_4x4()

root.location.z = -min(point.z for point in base_points)
bpy.context.view_layer.update()

# Confirm the closed position before exporting the original open pose.
open_angle = hinge.rotation_euler.x
hinge.rotation_euler.x = math.pi / 2
bpy.context.view_layer.update()
closed_front = min(world_vertices(case), key=lambda point: point.y)
print(f"Hinge pivot: y={pivot_y * 1000:.2f} mm, z={pivot_z * 1000:.2f} mm")
print(f"Lid opens at {math.degrees(open_angle):.2f}° and closes at 90°")
print(f"Closed front alignment: {(closed_front.y - base_front) * 1000:.2f} mm")
hinge.rotation_euler.x = open_angle
bpy.context.view_layer.update()

# Give the recessed finger grip the same finish family as the case, with the
# rougher surface of a cutout so it does not look like a separate silver insert.
grip = bpy.data.objects["UcEDhfwzyyGMEfj"]
grip_finish = grip.data.materials[0].copy()
grip_finish.name = "Finger recess aluminium"
surface = grip_finish.node_tree.nodes.get("Principled BSDF")
for channel in ("Base Color", "Metallic", "Roughness", "Normal"):
    for link in list(surface.inputs[channel].links):
        grip_finish.node_tree.links.remove(link)
surface.inputs["Base Color"].default_value = (0.028, 0.027, 0.030, 1)
surface.inputs["Metallic"].default_value = 0.72
surface.inputs["Roughness"].default_value = 0.62
grip.data.materials[0] = grip_finish

bpy.ops.export_scene.gltf(filepath=str(destination), export_format="GLB", export_image_format="AUTO")
