"""Draw the Describe Image charts (bar, line, pie, table) as SVG files in public/charts/.

Run:  python3 tools/make_charts.py
Original data written for this simulator. 1200x800 (3:2, the same frame as the photos), white background,
large text so they read well on a laptop. Colours: a colour-blind-safe categorical palette.
"""
import math, os
from xml.sax.saxutils import escape as x

OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'charts')
W, H = 1200, 800
FONT = "font-family='Arial, Helvetica, sans-serif'"
INK, MUTED, GRID = '#191919', '#555555', '#dddddd'
BLUE = '#257de0'
CAT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#6a4ce2', '#ec4647']


def svg(title, body, sub=''):
    return (f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {W} {H}' width='{W}' height='{H}' {FONT}>"
            f"<rect width='{W}' height='{H}' fill='#ffffff'/>"
            f"<text x='{W/2}' y='62' text-anchor='middle' font-size='38' font-weight='700' fill='{INK}'>{x(title)}</text>"
            + (f"<text x='{W/2}' y='104' text-anchor='middle' font-size='26' fill='{MUTED}'>{x(sub)}</text>" if sub else '')
            + body + '</svg>')


def axes(x0, y0, x1, y1, vmax, step, unit=''):
    """Horizontal grid lines with value labels; returns a function value -> y."""
    out = ''
    ty = lambda v: y1 - (v / vmax) * (y1 - y0)
    v = 0
    while v <= vmax + 1e-9:
        y = ty(v)
        out += f"<line x1='{x0}' y1='{y:.1f}' x2='{x1}' y2='{y:.1f}' stroke='{GRID if v else MUTED}' stroke-width='{2 if v else 3}'/>"
        out += f"<text x='{x0-14}' y='{y+9:.1f}' text-anchor='end' font-size='24' fill='{MUTED}'>{v:g}{unit}</text>"
        v += step
    return out, ty


def bar(title, sub, labels, values, vmax, step, unit='', ylabel=''):
    x0, y0, x1, y1 = 150, 150, 1140, 680
    body, ty = axes(x0, y0, x1, y1, vmax, step, unit)
    n = len(labels); slot = (x1 - x0) / n; bw = slot * (0.62 if n <= 7 else 0.7)
    fs = 26 if n <= 7 else 22
    for i, (l, v) in enumerate(zip(labels, values)):
        cx = x0 + slot * (i + .5); top = ty(v); r = 4
        h = y1 - top
        body += (f"<path d='M{cx-bw/2:.1f},{y1} V{top+r:.1f} Q{cx-bw/2:.1f},{top:.1f} {cx-bw/2+r:.1f},{top:.1f} "
                 f"H{cx+bw/2-r:.1f} Q{cx+bw/2:.1f},{top:.1f} {cx+bw/2:.1f},{top+r:.1f} V{y1} Z' fill='{BLUE}'/>")
        body += f"<text x='{cx:.1f}' y='{top-12:.1f}' text-anchor='middle' font-size='{fs}' font-weight='700' fill='{INK}'>{v:g}{unit}</text>"
        body += f"<text x='{cx:.1f}' y='{y1+38}' text-anchor='middle' font-size='{fs}' fill='{INK}'>{x(l)}</text>"
    if ylabel:
        body += f"<text transform='translate(40,{(y0+y1)/2}) rotate(-90)' text-anchor='middle' font-size='24' fill='{MUTED}'>{x(ylabel)}</text>"
    return svg(title, body, sub)


def line(title, sub, labels, series, vmax, step, unit='', ylabel=''):
    x0, y0, x1, y1 = 150, 150, 1010 if len(series) > 1 else 1120, 680
    body, ty = axes(x0, y0, x1, y1, vmax, step, unit)
    n = len(labels); dx = (x1 - x0) / (n - 1)
    for i, l in enumerate(labels):
        body += f"<text x='{x0+dx*i:.1f}' y='{y1+38}' text-anchor='middle' font-size='24' fill='{INK}'>{x(l)}</text>"
    for k, (name, vals) in enumerate(series):
        c = CAT[k]
        pts = ' '.join(f"{x0+dx*i:.1f},{ty(v):.1f}" for i, v in enumerate(vals))
        body += f"<polyline points='{pts}' fill='none' stroke='{c}' stroke-width='5' stroke-linejoin='round'/>"
        for i, v in enumerate(vals):
            body += f"<circle cx='{x0+dx*i:.1f}' cy='{ty(v):.1f}' r='8' fill='{c}' stroke='#fff' stroke-width='3'/>"
            if len(series) == 1:
                body += f"<text x='{x0+dx*i:.1f}' y='{ty(v)-18:.1f}' text-anchor='middle' font-size='22' font-weight='700' fill='{INK}'>{v:g}</text>"
        if len(series) > 1:
            body += f"<text x='{x1+18}' y='{ty(vals[-1])+9:.1f}' font-size='26' font-weight='700' fill='{INK}'>{x(name)}</text>"
    if ylabel:
        body += f"<text transform='translate(40,{(y0+y1)/2}) rotate(-90)' text-anchor='middle' font-size='24' fill='{MUTED}'>{x(ylabel)}</text>"
    return svg(title, body, sub)


def pie(title, sub, parts):
    cx, cy, r = 420, 450, 280
    body, a = '', -math.pi / 2
    total = sum(v for _, v in parts)
    for k, (name, v) in enumerate(parts):
        b = a + 2 * math.pi * v / total
        large = 1 if b - a > math.pi else 0
        p1 = (cx + r * math.cos(a), cy + r * math.sin(a)); p2 = (cx + r * math.cos(b), cy + r * math.sin(b))
        body += (f"<path d='M{cx},{cy} L{p1[0]:.1f},{p1[1]:.1f} A{r},{r} 0 {large} 1 {p2[0]:.1f},{p2[1]:.1f} Z' "
                 f"fill='{CAT[k]}' stroke='#fff' stroke-width='4'/>")
        m = (a + b) / 2
        body += f"<text x='{cx+r*.66*math.cos(m):.1f}' y='{cy+r*.66*math.sin(m)+12:.1f}' text-anchor='middle' font-size='34' font-weight='700' fill='#fff'>{v}%</text>"
        ly = 250 + k * 80
        body += f"<rect x='780' y='{ly-30}' width='38' height='38' rx='6' fill='{CAT[k]}'/>"
        body += f"<text x='836' y='{ly}' font-size='30' fill='{INK}'>{x(name)} <tspan font-weight='700'>{v}%</tspan></text>"
        a = b
    return svg(title, body, sub)


def table(title, sub, head, rows):
    x0, y0, cw, rh = 200, 150, [400, 400], 74
    body = ''
    tw = sum(cw)
    body += f"<rect x='{x0}' y='{y0}' width='{tw}' height='{rh}' fill='{BLUE}'/>"
    xs = [x0, x0 + cw[0]]
    for j, h in enumerate(head):
        body += f"<text x='{xs[j]+28}' y='{y0+49}' font-size='30' font-weight='700' fill='#fff'>{x(h)}</text>"
    for i, row in enumerate(rows):
        y = y0 + rh * (i + 1)
        body += f"<rect x='{x0}' y='{y}' width='{tw}' height='{rh}' fill='{'#f1f5fb' if i % 2 else '#ffffff'}' stroke='{GRID}'/>"
        for j, c in enumerate(row):
            body += f"<text x='{xs[j]+28}' y='{y+49}' font-size='30' fill='{INK}' font-weight='{700 if j == 0 else 400}'>{x(c)}</text>"
    return svg(title, body, sub)


CHARTS = {
    'travel': bar('How people travel to work in Leeds', 'Percentage of workers, 2026',
                  ['Car', 'Bus', 'Walking', 'Train', 'Bicycle'], [38, 22, 18, 13, 9], 40, 10, '%'),
    'parkvisits': line('Visitors to Riverside Park in 2026', 'Thousands of visitors each month',
                       ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
                       [('Visitors', [4, 5, 7, 10, 14, 18, 22, 21, 15, 10, 6, 9])], 25, 5, '', 'Visitors (thousands)'),
    'hobbies': pie('Favourite free-time activities', 'A survey of 200 adults in Bristol',
                   [('Watching TV', 35), ('Sport and exercise', 25), ('Reading', 20), ('Gardening', 12), ('Other', 8)]),
    'libraryhours': table('Riverside Library opening hours', 'From January 2027',
                          ['Day', 'Opening hours'],
                          [['Monday', '9 am – 5 pm'], ['Tuesday', '9 am – 7 pm'], ['Wednesday', '9 am – 5 pm'],
                           ['Thursday', '9 am – 7 pm'], ['Friday', '9 am – 5 pm'], ['Saturday', '10 am – 4 pm'],
                           ['Sunday', 'Closed']]),
    'rainfall': bar('Average rainfall in Manchester', 'Millimetres of rain each month',
                    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
                    [80, 60, 65, 55, 60, 70, 75, 85, 75, 95, 95, 100], 100, 20, '', 'Rainfall (mm)'),
    'budget': pie("How the Brown family spends its money", 'Monthly budget',
                  [('Housing', 40), ('Food', 22), ('Bills', 15), ('Transport', 13), ('Free time', 10)]),
    'cinematickets': line('Tickets sold at a town cinema', 'Thousands of tickets each year',
                   ['2019', '2020', '2021', '2022', '2023', '2024', '2025'],
                   [('Adults', [30, 10, 14, 22, 26, 28, 31]), ('Children', [16, 4, 7, 11, 13, 15, 17])], 35, 5, '', 'Tickets (thousands)'),
    'recycling': bar('Household waste recycled in Hillford', 'Percentage of all household waste',
                     ['2016', '2018', '2020', '2022', '2024', '2026'], [28, 32, 38, 43, 47, 52], 60, 10, '%'),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, s in CHARTS.items():
        with open(os.path.join(OUT, name + '.svg'), 'w') as f:
            f.write(s)
    print('wrote', len(CHARTS), 'charts to', os.path.normpath(OUT))
