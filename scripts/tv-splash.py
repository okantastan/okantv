import cairocffi as cairo, math, sys
S = 1152  # 288dp @4x; Android 12 açılışı ortadaki 192dp daireyi gösterir
def draw(path, size=S, bg=None):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(surf)
    k = size / S
    c.scale(k, k)
    if bg:
        c.set_source_rgb(*bg); c.paint()
    cx = cy = S / 2
    # içeriği Android 12'nin dairesel maskesine sığacak kadar küçült
    c.translate(cx, cy); c.scale(0.78, 0.78); c.translate(-cx, -cy)
    # yumuşak ışıltı: kehribar + mor
    for (ox, oy, r, col, a) in [(-70, 40, 380, (0.96, 0.65, 0.14), 0.30), (90, -60, 400, (0.48, 0.36, 0.95), 0.28), (0, 0, 300, (1.0, 0.45, 0.35), 0.16)]:
        g = cairo.RadialGradient(cx + ox, cy + oy, 0, cx + ox, cy + oy, r)
        g.add_color_stop_rgba(0, *col, a)
        g.add_color_stop_rgba(0.35, *col, a * 0.55)
        g.add_color_stop_rgba(0.7, *col, a * 0.15)
        g.add_color_stop_rgba(1, *col, 0)
        c.set_source(g); c.paint()
    # TV ekranı (yuvarlatılmış dikdörtgen)
    w, h, rr = 430, 290, 46
    x, y = cx - w / 2, cy - h / 2 - 14
    def rrect(x, y, w, h, r):
        c.new_sub_path()
        c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
        c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
        c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
        c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
        c.close_path()
    # ekran içi: koyu cam + üstten hafif parlama
    rrect(x, y, w, h, rr)
    g = cairo.LinearGradient(x, y, x + w, y + h)
    g.add_color_stop_rgba(0, 0.16, 0.15, 0.24, 0.95)
    g.add_color_stop_rgba(1, 0.08, 0.08, 0.12, 0.95)
    c.set_source(g); c.fill_preserve()
    g = cairo.LinearGradient(x, y, x + w, y + h)
    g.add_color_stop_rgba(0, 1.0, 0.78, 0.38, 0.95)
    g.add_color_stop_rgba(1, 0.62, 0.52, 1.0, 0.95)
    c.set_source(g); c.set_line_width(16); c.stroke()
    # parlama
    rrect(x + 22, y + 22, w - 44, (h - 44) * 0.42, rr - 18)
    g = cairo.LinearGradient(0, y, 0, y + h * 0.5)
    g.add_color_stop_rgba(0, 1, 1, 1, 0.10); g.add_color_stop_rgba(1, 1, 1, 1, 0)
    c.set_source(g); c.fill()
    # oynat üçgeni (yuvarlatılmış)
    t = 70
    px, py = cx + 10, y + h / 2
    pts = [(px - t * 0.8, py - t), (px - t * 0.8, py + t), (px + t * 1.0, py)]
    c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_width(26)
    c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.close_path()
    g = cairo.LinearGradient(px - t, py - t, px + t, py + t)
    g.add_color_stop_rgb(0, 1.0, 0.80, 0.35); g.add_color_stop_rgb(1, 0.96, 0.60, 0.20)
    c.set_source(g); c.fill_preserve(); c.stroke()
    # ayak
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_width(16)
    g = cairo.LinearGradient(cx - 90, 0, cx + 90, 0)
    g.add_color_stop_rgba(0, 1.0, 0.78, 0.38, 0.8); g.add_color_stop_rgba(1, 0.62, 0.52, 1.0, 0.8)
    c.set_source(g)
    c.move_to(cx - 80, y + h + 40); c.line_to(cx + 80, y + h + 40); c.stroke()
    # anten / sinyal dalgaları sağ üstte
    c.set_line_width(12)
    for i, a in enumerate([0.85, 0.6, 0.35]):
        r = 40 + i * 34
        c.set_source_rgba(0.75, 0.66, 1.0, a)
        c.arc(x + w - 4, y + 4, r, -math.pi * 0.42, -math.pi * 0.08); c.stroke()
    surf.write_to_png(path)
draw(sys.argv[1])
