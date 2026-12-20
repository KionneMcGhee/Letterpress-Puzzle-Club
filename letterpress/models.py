from django.conf import settings
from django.db import models


class Challenge(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.CASCADE
    )
    title = models.CharField(max_length=64)
    description = models.CharField(max_length=180)
    color = models.CharField(max_length=12)
    grid = models.JSONField()
    clues = models.JSONField()
    edition = models.PositiveIntegerField(default=1)
    created = models.DateTimeField(auto_now_add=True)


class Run(models.Model):
    challenge = models.ForeignKey(
        Challenge, related_name="runs", on_delete=models.CASCADE
    )
    edition = models.PositiveIntegerField()
    player = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    progress = models.JSONField(default=dict)
    score = models.PositiveIntegerField(default=0)
    finished = models.DateTimeField(null=True)
    started = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["challenge", "edition", "player"], name="one_run_per_edition"
            )
        ]


class FirebaseIdentity(models.Model):
    uid = models.CharField(max_length=128, unique=True)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
