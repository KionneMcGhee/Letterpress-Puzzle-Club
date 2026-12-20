import re
from .solver import Boggle

COLORS = {"moss", "night", "clay", "blue"}


def text_value(value, name, maximum, minimum=1):
    if not isinstance(value, str) or not minimum <= len(value.strip()) <= maximum:
        raise ValueError(f"{name} must contain {minimum}–{maximum} characters.")
    return value.strip()


def validate_challenge(data):
    title = text_value(data.get("title"), "Title", 64)
    description = text_value(data.get("description", ""), "Description", 180, 0)
    grid = data.get("grid")
    if (
        not isinstance(grid, list)
        or len(grid) != 4
        or any(not isinstance(row, list) or len(row) != 4 for row in grid)
    ):
        raise ValueError("Use a four-by-four board.")
    if any(
        not isinstance(tile, str) or not re.fullmatch(r"[A-Za-z]|[Qq][Uu]", tile)
        for row in grid
        for tile in row
    ):
        raise ValueError("Give each tile one letter or Qu.")
    grid = [[tile.upper() for tile in row] for row in grid]
    clues = data.get("clues")
    if not isinstance(clues, list) or not 2 <= len(clues) <= 8:
        raise ValueError("Add between two and eight clues.")
    checked = []
    for index, clue in enumerate(clues, 1):
        if not isinstance(clue, dict):
            raise ValueError("Each clue needs a question and an answer.")
        question = text_value(clue.get("text"), f"Clue {index}", 140)
        answer = text_value(clue.get("answer"), f"Answer {index}", 32, 3).upper()
        if not re.fullmatch("[A-Z]+", answer):
            raise ValueError(f"Answer {index} must use letters only.")
        if answer in [item["answer"] for item in checked]:
            raise ValueError("Give each clue a different answer.")
        checked.append({"text": question, "answer": answer})
    answers = [c["answer"] for c in checked]
    found = set(Boggle(grid, answers).getSolution())
    for word in answers:
        if word not in found:
            raise ValueError(
                f"{word} cannot be traced on this board. Use adjacent tiles only once."
            )
    color = data.get("color", "moss")
    if not isinstance(color, str) or color not in COLORS:
        raise ValueError("Choose a board color.")
    return dict(
        title=title, description=description, grid=grid, clues=checked, color=color
    )
