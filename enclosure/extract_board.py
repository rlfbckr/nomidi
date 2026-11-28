"""Extract NOMIDI board geometry from the Eagle .brd into board.json.

Run from enclosure/:  python3 extract_board.py [path/to/board.brd]
Coordinates are Eagle board coordinates in mm (origin bottom-left, y = back).
"""
import json
import math
import sys
import xml.etree.ElementTree as ET

BRD = sys.argv[1] if len(sys.argv) > 1 else '../pcb/NOMIDI_Controller_006_clean.brd'

root = ET.parse(BRD).getroot()
packages = {p.get('name'): p for p in root.iter('package')}
plain = root.find('.//board/plain')

# board outline: bounding box of the dimension layer (20); corners are 90° arcs
dim = [w for w in plain if w.tag == 'wire' and w.get('layer') == '20']
xs = [float(w.get(k)) for w in dim for k in ('x1', 'x2')]
ys = [float(w.get(k)) for w in dim for k in ('y1', 'y2')]
arc = next(w for w in dim if w.get('curve'))
corner_r = abs(float(arc.get('x2')) - float(arc.get('x1')))
outline = {'w': max(xs) - min(xs), 'h': max(ys) - min(ys), 'r': corner_r}

holes = [{'x': float(h.get('x')), 'y': float(h.get('y')), 'd': float(h.get('drill'))}
         for h in plain if h.tag == 'hole']


def parse_rot(rot):
    rot = rot or 'R0'
    return rot.startswith('M'), float(rot.lstrip('MR'))


def to_board(ex, ey, mirror, deg, x, y):
    if mirror:
        x = -x
    a = math.radians(deg)
    return ex + x * math.cos(a) - y * math.sin(a), ey + x * math.sin(a) + y * math.cos(a)


pkg_bbox = {}
for name, pkg in packages.items():
    pts = []
    for g in pkg:
        if g.tag in ('pad', 'smd') or (g.tag == 'wire' and g.get('layer') in ('21', '51')):
            for kx, ky in (('x', 'y'), ('x1', 'y1'), ('x2', 'y2')):
                if g.get(kx):
                    pts.append((float(g.get(kx)), float(g.get(ky))))
    if pts:
        pkg_bbox[name] = {'x0': min(p[0] for p in pts), 'x1': max(p[0] for p in pts),
                          'y0': min(p[1] for p in pts), 'y1': max(p[1] for p in pts)}

elements, pads = [], []
for e in root.findall('.//elements/element'):
    mirror, deg = parse_rot(e.get('rot'))
    ex, ey = float(e.get('x')), float(e.get('y'))
    elements.append({'name': e.get('name'), 'pkg': e.get('package'), 'value': e.get('value'),
                     'x': ex, 'y': ey, 'rot': deg, 'mirror': mirror})
    # through-hole pads: their leads stick out of the PCB bottom
    for p in packages[e.get('package')]:
        if p.tag == 'pad':
            bx, by = to_board(ex, ey, mirror, deg, float(p.get('x')), float(p.get('y')))
            pads.append([round(bx, 2), round(by, 2)])

json.dump({'source': BRD.split('/')[-1], 'outline': outline, 'holes': holes,
           'packages': pkg_bbox, 'elements': elements, 'pads': pads},
          open('board.json', 'w'), indent=1)
print(f"board.json: {outline['w']} x {outline['h']} mm, r={corner_r}, {len(holes)} holes, "
      f"{len(elements)} elements, {len(pads)} THT pads")
edge = min(min(x, y, outline['w'] - x, outline['h'] - y) for x, y in pads)
print(f"closest THT pad to board edge: {edge:.2f} mm")
