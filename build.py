"""Build index.html from ../videos.md. Run: python3 build.py"""
import hashlib, html, json, pathlib, re

HERE = pathlib.Path(__file__).parent
SRC = HERE.parent / "videos.md"
LISTS = {  # number: (Arabic name, icon, colour)
    1: ("التنظيم والمسؤولية", "🗂️", "#1d7a8c"),
    2: ("الذكاء والتفكير", "🧩", "#c2541d"),
    3: ("المهارات الحياتية", "🚸", "#3f7d2c"),
    4: ("المشاعر والأخلاق", "🤝", "#b83a5e"),
    5: ("اللغة العربية", "✏️", "#2f5bb0"),
    6: ("ركن المسلم", "🕌", "#0f7a5a"),
}
ar = lambda n: str(n).translate(str.maketrans("0123456789", "٠١٢٣٤٥٦٧٨٩"))
secs = lambda d: sum(int(p) * 60 ** i for i, p in enumerate(reversed(d.split(":"))))


def short(title, channel):
    parts = [p.strip() for p in title.split("|")]
    first = parts[1] if parts[0] == channel and len(parts) > 1 else parts[0]
    t = re.sub(r"\s*بدون موسيق[ىي]\s*", " ", first)
    t = re.sub(r"\s*[A-Za-z][A-Za-z \-]*$", "", t)          # trailing English
    t = re.sub(r"^\d+-\s*", "", t)
    return re.sub(r"\s+", " ", t).strip(" -–|")


def ages(text):
    n = [int(x) for x in re.findall(r"\d+", text)]
    assert n, text
    return [n[0], n[-1]]


def source(body):
    """A line "- **File:** https://..." makes a video play from our own file, not from YouTube."""
    m = re.search(r"^- \*\*File:\*\* (https://\S+)$", body, re.M)
    return {"src": "file", "file": m[1]} if m else {}


def parse():
    lists = {n: [] for n in LISTS}
    for m in re.finditer(r"^### (\d)\.(\d+) (.+?)\n(.*?)(?=^##|\Z)", SRC.read_text("utf-8"), re.M | re.S):
        n, body = int(m[1]), m[4]
        f = lambda k: re.search(rf"^- \*\*{re.escape(k)}:\*\* (.+)$", body, re.M)[1].strip()
        lists[n].append({"id": f("ID"), "t": short(m[3], f("Channel")), "s": f("Skill / lesson"), "d": secs(f("Duration")),
                         "a": ages(f("Age")), **source(body)})
    return lists


def main():
    lists = parse()
    total = sum(map(len, lists.values()))
    declared = int(re.search(r"^main_videos: (\d+)", SRC.read_text("utf-8"), re.M)[1])
    ids = [v["id"] for vs in lists.values() for v in vs]
    assert total == declared and len(set(ids)) == total, (total, declared)
    assert all(re.fullmatch(r"[\w-]{11}", i) for i in ids) and all(v["t"] for vs in lists.values() for v in vs)
    cards, data = [], []
    for i, (n, (name, icon, col)) in enumerate(LISTS.items()):
        vs = lists[n]
        mins = round(sum(v["d"] for v in vs) / 60)
        data.append({"key": f"c{n}", "name": name, "icon": icon, "color": col, "videos": vs})
        cards.append(
            f'<button class="card" data-list="{i}" style="--c:{col}"><span class="icon" aria-hidden="true">{icon}</span>'
            f'<span class="name">{html.escape(name)}</span>'
            f'<span class="meta" id="meta{i}">{ar(len(vs))} فيديوهات، {ar(mins)} دقيقة</span></button>')
    page = (HERE / "template.html").read_text("utf-8")
    page = page.replace("{{CARDS}}", "\n".join(cards))
    page = page.replace("{{DATA}}", json.dumps(data, ensure_ascii=False).replace("</", "<\\/"))
    # A new version number makes browsers load the new files at once.
    page = page.replace("{{V}}", hashlib.sha1(b"".join((HERE / f).read_bytes() for f in sorted(p.name for p in HERE.glob("*.js") if p.name != "test.js") + ["style.css"])).hexdigest()[:8])
    (HERE / "index.html").write_text(page, "utf-8")
    print(f"index.html: {len(LISTS)} lists, {total} videos")


if __name__ == "__main__":
    main()
