"""Pistache — étude 01 : face, sans bras ni vêtements."""
from pathlib import Path
import argparse
import cairosvg

W, H = 800, 800
SKIN = '#728653'
DEFS = '''<defs>
<radialGradient id="skin" cx=".30" cy=".24" r=".82"><stop stop-color="#dce7a4"/><stop offset=".65" stop-color="#a9bc70"/><stop offset="1" stop-color="#71884f"/></radialGradient>
<radialGradient id="belly" cx=".38" cy=".15" r=".9"><stop stop-color="#e9e9b5"/><stop offset="1" stop-color="#a9b775"/></radialGradient>
<radialGradient id="cheek"><stop stop-color="#d9a178" stop-opacity=".7"/><stop offset="1" stop-color="#d9a178" stop-opacity="0"/></radialGradient>
</defs>'''


def el(x, y, rx, ry, fill, stroke='none', width=1):
    return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{width}"/>'


def path(d, fill='none', stroke='none', width=1):
    return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linecap="round" stroke-linejoin="round"/>'


def drawing():
    s = DEFS + '<rect width="800" height="800" fill="white"/>'
    # Tail aligned behind the body: the rear segments overlap in frontal projection.
    for cy, rx, ry in [(622, 92, 48), (614, 122, 57), (592, 145, 71)]:
        s += el(400, cy, rx, ry, 'url(#skin)', SKIN, 3)
    # Rising abdomen, overlapping segments from bottom to top.
    for cy, rx, ry in [(551, 138, 76), (481, 123, 80), (410, 112, 78)]:
        s += el(400, cy, rx, ry, 'url(#skin)', SKIN, 3)
        s += el(400, cy + 10, rx * .73, ry * .69, 'url(#belly)')
    # Head and facial rig, based on the V01 palette and facial proportions.
    s += '<g transform="translate(-37.5 -122) scale(1.25)">'
    s += el(350, 308, 111, 118, 'url(#skin)', SKIN, 3)
    s += path('M262 278 Q272 225 321 210', 'none', '#e5ebbc', 6)
    s += el(292, 343, 37, 22, 'url(#cheek)') + el(409, 344, 37, 22, 'url(#cheek)')
    for x, y in [(304, 286), (396, 286)]:
        s += el(x, y, 29, 26, '#fff9e7', '#778757', 2)
        s += el(x, y + 1, 12, 16, '#516548') + el(x - 3, y - 5, 4, 4, '#fffdf2')
        s += path(f'M{x-24} {y-37} Q{x} {y-52} {x+23} {y-39}', 'none', '#64784d', 7)
    s += el(350, 320, 19, 12, 'url(#belly)')
    s += path('M323 359 Q350 383 377 359', 'none', '#5d5145', 4)
    s += '</g>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">{s}</svg>'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--out', type=Path, default=Path(__file__).parent)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    svg = drawing()
    (args.out / 'pistache_face.svg').write_text(svg, encoding='utf-8')
    cairosvg.svg2png(bytestring=svg.encode(), write_to=str(args.out / 'pistache_face.png'))


if __name__ == '__main__':
    main()
