from django.db import migrations
from letterpress.catalog import CATALOG, folded


def seed(apps, schema_editor):
    Challenge = apps.get_model("letterpress", "Challenge")
    for i, (title, description, color, rows, pairs) in enumerate(CATALOG):
        grid = folded(rows)
        for _ in range(i):
            grid = [list(row) for row in zip(*grid[::-1])]
        Challenge.objects.create(
            title=title,
            description=description,
            color=color,
            grid=grid,
            clues=[{"text": q, "answer": a} for q, a in pairs],
        )


class Migration(migrations.Migration):
    dependencies = [("letterpress", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
