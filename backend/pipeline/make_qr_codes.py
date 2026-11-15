"""
make_qr_codes.py

Makes the printable QR codes for every node tagged `qr=<code>` in final.osm.

For each code it writes:
  <out>/<CODE>.png     one card: the QR code, the code, and where it is
  <out>/sheet.pdf      all cards on A4 pages (32 per page by default), ready to print
  <out>/codes.csv      code, name, building, level, and the text in the QR

It reads the OSM file directly, so it works before you re-run the ingest and
needs no database.

Run from the repo root:

    pip install "qrcode[pil]"
    python -m backend.pipeline.make_qr_codes
    python -m backend.pipeline.make_qr_codes --osm backend/data/final.osm --out qr_codes

How many codes go on each page: change CODES_PER_PAGE just below (the number
is used every time), or for one run only add  --per-page 16  to the command.

What is inside each QR code is   campusnav://qr/<CODE>   by default. The app
accepts that and also the bare code. If you later put the app on the web,
re-run with  --prefix https://your-domain/q/  and reprint; the codes in the
map do not change.
"""

import argparse
import csv
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

CODE_RE = re.compile(r"^[A-Za-z0-9_-]{1,32}$")  # same rule as the ingest
DEFAULT_PREFIX = "campusnav://qr/"

# ---------------------------------------------------------------------------
# HOW MANY QR CODES PER PAGE OF THE PDF
#
# Change this number to change the PDF. Any whole number from 1 up works.
# Examples: 32 (small stickers), 16, 10, 8, 4, 1.
# The layout (how many columns and rows) is worked out by itself so the
# codes are as large as the page allows. To try a number once without
# editing this file:  python -m backend.pipeline.make_qr_codes --per-page 16
# ---------------------------------------------------------------------------
CODES_PER_PAGE = 32

CARD_W, CARD_H = 1100, 1500
PAGE_W, PAGE_H = 2480, 3508  # A4 at 300 dpi

PAGE_MARGIN = 60     # empty border around the page, in pixels (5 mm)
CARD_GAP = 16        # space between cards (1.4 mm), for cutting
MAX_CARD_SCALE = 1.1  # a card is never printed larger than the old 4-per-page size
QR_SIDE = 860         # the QR code inside a full-size card, in pixels


_ORDINALS = ["Ground floor", "First floor", "Second floor", "Third floor",
             "Fourth floor", "Fifth floor", "Sixth floor", "Seventh floor",
             "Eighth floor", "Ninth floor", "Tenth floor"]


def level_label(level):
    """"0" -> "Ground floor", "1" -> "First floor", "-1" -> "Basement"."""
    text = str(level if level is not None else "0").split(";")[0].strip()
    try:
        n = int(text)
    except ValueError:
        return text  # something like "M": print it as typed
    if n == -1:
        return "Basement"
    if n < -1:
        return f"Basement {-n}"
    if n < len(_ORDINALS):
        return _ORDINALS[n]
    return f"Floor {n}"


def read_qr_nodes(osm_path):
    """Return [{code, name, building, level, node_id}] for tagged nodes."""
    tree = ET.parse(str(osm_path))
    found = []
    for node in tree.getroot().iter("node"):
        tags = {t.get("k"): t.get("v") for t in node.findall("tag")}
        code = (tags.get("qr") or "").strip()
        if not code:
            continue
        found.append(
            {
                "code": code,
                "name": (tags.get("name") or tags.get("loc_name") or "").strip(),
                "building": (tags.get("building_name") or "").strip(),
                "level": (tags.get("level") or "0").split(";")[0],
                "node_id": node.get("id"),
            }
        )
    return found


def check_codes(nodes):
    """Split into (good, problems). Problems are human-readable strings."""
    good, problems, seen = [], [], {}
    for n in nodes:
        code = n["code"]
        if not CODE_RE.match(code):
            problems.append(
                f"node {n['node_id']}: invalid code {code!r} "
                "(letters, digits, - and _ only, max 32)"
            )
            continue
        key = code.lower()
        if key in seen:
            problems.append(
                f"code {code!r} is used by nodes {seen[key]} and {n['node_id']}"
            )
            continue
        seen[key] = n["node_id"]
        good.append(n)
    return good, problems


def _font(size, bold=False):
    from PIL import ImageFont

    names = (
        ["arialbd.ttf", "DejaVuSans-Bold.ttf"]
        if bold
        else ["arial.ttf", "DejaVuSans.ttf"]
    )
    for name in names:
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size=size)


def _centered(draw, text, y, font, fill, width):
    box = draw.textbbox((0, 0), text, font=font)
    draw.text(((width - (box[2] - box[0])) / 2, y), text, font=font, fill=fill)


def _wrap(draw, text, font, max_width):
    words, lines, line = text.split(), [], ""
    for w in words:
        trial = (line + " " + w).strip()
        if draw.textbbox((0, 0), trial, font=font)[2] <= max_width or not line:
            line = trial
        else:
            lines.append(line)
            line = w
    if line:
        lines.append(line)
    return lines


def make_card(node, payload, scale=1.0):
    """Draw one card. scale=1.0 is the full-size card (CARD_W x CARD_H).

    For the printed sheet the card is drawn directly at its small size
    instead of being shrunk afterwards: every square of the QR code is then
    a whole number of pixels, so it stays sharp and scans reliably, and the
    text stays crisp too."""
    import qrcode
    from PIL import Image, ImageDraw

    def S(v):  # scale a full-size measurement
        return max(1, int(round(v * scale)))

    card_w, card_h = int(CARD_W * scale), int(CARD_H * scale)

    qr = qrcode.QRCode(
        error_correction=qrcode.constants.ERROR_CORRECT_Q,  # survives scuffs
        box_size=1,
        border=3,
    )
    qr.add_data(payload)
    qr.make(fit=True)
    modules = len(qr.get_matrix())  # squares across, quiet border included
    qr.box_size = max(1, S(QR_SIDE) // modules)  # whole pixels per square
    qr_img = qr.make_image(fill_color="black", back_color="white").convert("RGB")
    side = qr_img.size[0]

    card = Image.new("RGB", (card_w, card_h), "white")
    draw = ImageDraw.Draw(card)
    draw.rectangle(
        [S(4), S(4), card_w - S(4) - 1, card_h - S(4) - 1],
        outline="#046c2f", width=S(8),
    )

    _centered(draw, "SCAN TO START NAVIGATION", S(70), _font(S(58), True), "#046c2f", card_w)
    _centered(draw, "Campus Navigation", S(150), _font(S(44)), "#444444", card_w)
    card.paste(qr_img, ((card_w - side) // 2, S(260)))

    y = S(260) + side + S(40)
    _centered(draw, node["code"], y, _font(S(96), True), "black", card_w)
    y += S(130)
    name_font = _font(S(50))
    for line in _wrap(draw, node["name"] or "", name_font, card_w - S(160))[:2]:
        _centered(draw, line, y, name_font, "#222222", card_w)
        y += S(64)
    where = ", ".join(x for x in [node["building"], level_label(node["level"])] if x)
    _centered(draw, where, y + S(10), _font(S(42)), "#555555", card_w)
    return card


def best_grid(per_page):
    """Choose how to lay `per_page` cards out on an A4 page.

    Tries every number of columns and keeps the one that lets the cards be
    printed largest. Returns (columns, rows, scale), where scale is how much
    a full-size card (CARD_W x CARD_H) is shrunk."""
    if per_page < 1:
        raise ValueError("The number of codes per page must be 1 or more.")
    usable_w = PAGE_W - 2 * PAGE_MARGIN
    usable_h = PAGE_H - 2 * PAGE_MARGIN
    best = None
    for cols in range(1, per_page + 1):
        rows = math.ceil(per_page / cols)
        cell_w = (usable_w - (cols - 1) * CARD_GAP) / cols
        cell_h = (usable_h - (rows - 1) * CARD_GAP) / rows
        scale = min(cell_w / CARD_W, cell_h / CARD_H, MAX_CARD_SCALE)
        empty = cols * rows - per_page
        key = (round(scale, 4), -empty, -rows)  # biggest first, then fewest empty slots
        if best is None or key > best[0]:
            best = (key, cols, rows, scale)
    return best[1], best[2], best[3]


def sheet_scale(per_page):
    """How much smaller than full size the cards are on the printed sheet."""
    return best_grid(per_page)[2]


def qr_size_mm(per_page):
    """Printed width of the QR square itself, in millimetres."""
    _, _, scale = best_grid(per_page)
    return QR_SIDE * scale / 300 * 25.4


def build_pages(cards, per_page=CODES_PER_PAGE):
    """Lay the cards out on A4 pages. Returns a list of PIL images.

    `cards` should be drawn with make_card(..., scale=sheet_scale(per_page))."""
    from PIL import Image

    cols, rows, scale = best_grid(per_page)
    cw, ch = int(CARD_W * scale), int(CARD_H * scale)
    block_w = cols * cw + (cols - 1) * CARD_GAP
    block_h = rows * ch + (rows - 1) * CARD_GAP
    origin_x = (PAGE_W - block_w) // 2   # centre the block on the page
    origin_y = (PAGE_H - block_h) // 2

    pages = []
    for i in range(0, len(cards), per_page):
        page = Image.new("RGB", (PAGE_W, PAGE_H), "white")
        for j, card in enumerate(cards[i : i + per_page]):
            col, row = j % cols, j // cols
            small = card
            if small.size != (cw, ch):  # only if given full-size cards
                small = card.resize((cw, ch), Image.LANCZOS)
            page.paste(
                small,
                (origin_x + col * (cw + CARD_GAP), origin_y + row * (ch + CARD_GAP)),
            )
        pages.append(page)
    return pages


def make_sheet(cards, path, per_page=CODES_PER_PAGE):
    """`per_page` cards per A4 page -> multi-page PDF."""
    pages = build_pages(cards, per_page)
    if pages:
        pages[0].save(str(path), "PDF", resolution=300, save_all=True,
                      append_images=pages[1:])
    return len(pages)


def main(argv=None):
    parser = argparse.ArgumentParser(description="Make printable QR codes.")
    parser.add_argument("--osm", default="backend/data/final.osm")
    parser.add_argument("--out", default="backend/data/qr_codes")
    parser.add_argument("--prefix", default=DEFAULT_PREFIX)
    parser.add_argument(
        "--per-page", type=int, default=CODES_PER_PAGE,
        help=f"QR codes per PDF page (default {CODES_PER_PAGE}, set in the file)",
    )
    args = parser.parse_args(argv)
    if args.per_page < 1:
        print("--per-page must be 1 or more.")
        return 1

    osm = Path(args.osm)
    if not osm.exists():
        print(f"Cannot find {osm}. Use --osm to point at final.osm.")
        return 1

    nodes, problems = check_codes(read_qr_nodes(osm))
    for p in problems:
        print("  WARNING:", p)
    if not nodes:
        print("No nodes tagged qr=<code> found. Nothing to do.")
        return 1

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    cards, rows = [], []
    scale = sheet_scale(args.per_page)
    for n in sorted(nodes, key=lambda n: n["code"].lower()):
        payload = f"{args.prefix}{n['code']}"
        make_card(n, payload).save(out / f"{n['code']}.png")  # full-size card
        cards.append(make_card(n, payload, scale=scale))       # for the sheet
        rows.append([n["code"], n["name"], n["building"], n["level"], payload])
        print(f"  {n['code']:<14} {n['name']}")

    with open(out / "codes.csv", "w", newline="", encoding="utf-8") as fh:
        w = csv.writer(fh)
        w.writerow(["code", "name", "building", "level", "qr_text"])
        w.writerows(rows)

    pages = make_sheet(cards, out / "sheet.pdf", args.per_page)
    cols, rows, _ = best_grid(args.per_page)
    print(
        f"\n{len(cards)} codes written to {out}/  (print sheet.pdf)\n"
        f"{args.per_page} per page = {cols} across x {rows} down, {pages} page(s). "
        f"Each QR square prints about {qr_size_mm(args.per_page):.0f} mm wide."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())