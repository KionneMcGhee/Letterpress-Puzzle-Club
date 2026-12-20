# Curated boards. Each entry has one canonical answer per clue.
CATALOG = [
    (
        "The Glasshouse",
        "Under the glass roof, four botanical words are hiding among the leaves.",
        "moss",
        ["FERN", "ROSE", "VINE", "MOSS"],
        [
            ("A frond unfurls from this plant.", "FERN"),
            ("A bloom with a thorny stem.", "ROSE"),
            ("It climbs a trellis.", "VINE"),
            ("A soft green carpet on a stone.", "MOSS"),
        ],
    ),
    (
        "After Dark",
        "Watch the sky change from dusk to midnight.",
        "night",
        ["MOON", "STAR", "DUSK", "GLOW"],
        [
            ("Earth’s only natural satellite.", "MOON"),
            ("A pinprick of light from a distant sun.", "STAR"),
            ("The fading light just after sunset.", "DUSK"),
            ("The steady light of an ember.", "GLOW"),
        ],
    ),
    (
        "In the Margins",
        "Step inside the print shop and find the language of the page.",
        "clay",
        ["TYPE", "INKS", "PAGE", "EDIT"],
        [
            ("Letters set for printing.", "TYPE"),
            ("Liquids used to print in color.", "INKS"),
            ("One side of a leaf in a book.", "PAGE"),
            ("Revise a manuscript.", "EDIT"),
        ],
    ),
    (
        "Harbor Lights",
        "Follow the waterfront from the dock to the open sea.",
        "blue",
        ["PORT", "TIDE", "DOCK", "KEEL"],
        [
            ("Where a ship calls to load cargo.", "PORT"),
            ("The sea’s regular rise and fall.", "TIDE"),
            ("A landing where a boat is tied.", "DOCK"),
            ("The backbone along the bottom of a hull.", "KEEL"),
        ],
    ),
]


# The row order is deliberately rearranged: the visible answers turn corners and cross diagonals.
def folded(rows):
    path = [0, 5, 4, 1, 2, 7, 6, 3, 12, 9, 8, 13, 14, 11, 10, 15]
    flat = [""] * 16
    for index, letter in zip(path, "".join(rows)):
        flat[index] = letter
    return [flat[start : start + 4] for start in range(0, 16, 4)]


def curated_boards():
    for index, (title, description, color, rows, pairs) in enumerate(CATALOG, 1):
        grid = folded(rows)
        for _ in range(index - 1):
            grid = [list(row) for row in zip(*grid[::-1])]
        yield dict(
            id=index,
            edition=1,
            author="Puzzle desk",
            mine=False,
            count=len(pairs),
            title=title,
            description=description,
            grid=grid,
            color=color,
            key=[{"text": q, "answer": a} for q, a in pairs],
        )


if __name__ == "__main__":
    import json

    print(json.dumps(list(curated_boards())))
