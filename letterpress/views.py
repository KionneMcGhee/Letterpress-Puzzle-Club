import json
import re
import uuid
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django.conf import settings
from django.contrib.auth import authenticate, get_user_model, login, logout
from django.db import IntegrityError, transaction
from django.http import FileResponse, JsonResponse
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST, require_http_methods
from .models import Challenge, FirebaseIdentity, Run
from .rules import validate_challenge

User = get_user_model()


def fail(message, status=400):
    return JsonResponse({"error": message}, status=status)


def csrf_error(request, reason=""):
    return fail("Your session changed. Refresh the page and try again.", 403)


def payload(request):
    try:
        data = json.loads(request.body or b"{}")
    except (ValueError, UnicodeError):
        raise ValueError("Send a valid JSON object.")
    if not isinstance(data, dict):
        raise ValueError("Send a JSON object.")
    return data


def member(user):
    return user.is_authenticated and not user.username.startswith("guest:")


def display(user):
    return user.first_name or user.username


def profile(request):
    u = request.user
    return {"name": display(u) if member(u) else None, "isMember": member(u)}


@require_GET
@ensure_csrf_cookie
def home(request):
    return FileResponse(
        (settings.BASE_DIR / "web/index.html").open("rb"),
        content_type="text/html; charset=utf-8",
    )


@require_GET
@never_cache
def session(request):
    config = {
        k: settings.FIREBASE.get(k)
        for k in ("apiKey", "authDomain", "projectId", "appId")
    }
    return JsonResponse(
        {
            "user": profile(request),
            "csrf": get_token(request),
            "firebase": config if all(config.values()) else None,
        }
    )


def firebase_user(token):
    # Firebase checks the signature and lifetime. Check the returned identity against
    # our configured project before exchanging the token for a Django session.
    import base64

    cfg = settings.FIREBASE
    if not cfg.get("apiKey") or not cfg.get("projectId"):
        raise ValueError("Google sign-in is not configured.")
    if not isinstance(token, str) or len(token) > 12000:
        raise ValueError("Invalid sign-in token.")
    try:
        encoded = token.split(".")[1]
        claims = json.loads(
            base64.urlsafe_b64decode(encoded + "=" * (-len(encoded) % 4))
        )
        if (
            claims["aud"] != cfg["projectId"]
            or claims["iss"] != "https://securetoken.google.com/" + cfg["projectId"]
        ):
            raise ValueError()
        req = Request(
            "https://identitytoolkit.googleapis.com/v1/accounts:lookup?"
            + urlencode({"key": cfg["apiKey"]}),
            data=json.dumps({"idToken": token}).encode(),
            headers={"Content-Type": "application/json"},
        )
        with urlopen(req, timeout=8) as response:
            info = json.load(response)["users"][0]
        if info.get("disabled") or info["localId"] != claims["sub"]:
            raise ValueError()
        return info
    except (ValueError, KeyError, TypeError, IndexError, HTTPError):
        raise ValueError("Google could not verify this sign-in. Try again.")
    except (URLError, TimeoutError):
        raise ValueError("Google sign-in is temporarily unavailable.")


@require_POST
def account(request, action):
    try:
        data = payload(request)
        if action == "logout":
            logout(request)
        elif action == "register":
            name, password = data.get("name"), data.get("password")
            if not isinstance(name, str) or not re.fullmatch(
                r"[A-Za-z0-9_]{3,22}", name
            ):
                raise ValueError(
                    "Use 3–22 letters, numbers, or underscores for your player name."
                )
            if not isinstance(password, str) or not 8 <= len(password) <= 200:
                raise ValueError("Choose a password between 8 and 200 characters.")
            with transaction.atomic():
                user = (
                    request.user
                    if request.user.is_authenticated and not member(request.user)
                    else User()
                )
                user.username, user.first_name = name.lower(), name
                user.set_password(password)
                user.save()
            login(request, user)
        elif action == "login":
            name, password = data.get("name"), data.get("password")
            if (
                not isinstance(name, str)
                or not isinstance(password, str)
                or len(password) > 200
            ):
                raise ValueError("Enter a player name and password.")
            user = authenticate(
                request, username=name.strip().lower(), password=password
            )
            if not user:
                return fail("That player name and password do not match.", 401)
            login(request, user)
        elif action == "google":
            info = firebase_user(data.get("token"))
            with transaction.atomic():
                identity = (
                    FirebaseIdentity.objects.filter(uid=info["localId"])
                    .select_related("user")
                    .first()
                )
                if not identity:
                    user = (
                        request.user
                        if request.user.is_authenticated and not member(request.user)
                        else User()
                    )
                    user.username = "google:" + uuid.uuid4().hex
                    user.first_name = (info.get("displayName") or "Puzzle player")[:80]
                    user.set_unusable_password()
                    user.save()
                    identity = FirebaseIdentity.objects.create(
                        user=user, uid=info["localId"]
                    )
            login(request, identity.user)
        else:
            return fail("Unknown account action.", 404)
    except IntegrityError:
        return fail("That player name is already taken.", 409)
    except ValueError as exc:
        return fail(str(exc))
    return JsonResponse({"user": profile(request), "csrf": get_token(request)})


def summary(c, user):
    return {
        "id": c.pk,
        "title": c.title,
        "description": c.description,
        "grid": c.grid,
        "color": c.color,
        "count": len(c.clues),
        "edition": c.edition,
        "author": display(c.owner) if c.owner else "Puzzle desk",
        "mine": bool(c.owner_id and c.owner_id == user.pk),
    }


@require_http_methods(["GET", "POST"])
def catalog(request):
    if request.method == "GET":
        puzzles = Challenge.objects.select_related("owner").order_by("id")
        return JsonResponse({"items": [summary(c, request.user) for c in puzzles]})
    if not member(request.user):
        return fail("Sign in to publish a board.", 403)
    try:
        data = validate_challenge(payload(request))
    except ValueError as exc:
        return fail(str(exc))
    c = Challenge.objects.create(owner=request.user, **data)
    return JsonResponse(summary(c, request.user), status=201)


@require_http_methods(["GET", "PUT", "DELETE"])
@transaction.atomic
def manage(request, pk):
    c = Challenge.objects.select_related("owner").filter(pk=pk).first()
    if not c:
        return fail("This board is no longer available.", 404)
    if c.owner_id is None or c.owner_id != request.user.pk:
        return fail("Only the author can manage this board.", 403)
    if request.method != "GET":
        try:
            body = payload(request)
            if body.get("edition") != c.edition:
                return fail(
                    "This board changed. Reopen it to edit the latest edition.", 409
                )
            if request.method == "DELETE":
                c.delete()
                return JsonResponse({"deleted": True})
            for field, value in validate_challenge(body).items():
                setattr(c, field, value)
            c.edition += 1
            c.save()
        except ValueError as exc:
            return fail(str(exc))
    return JsonResponse({**summary(c, request.user), "clues": c.clues})


def state(run):
    c = run.challenge
    clues = []
    for index, item in enumerate(c.clues):
        progress = run.progress.get(str(index), {})
        status = progress.get("status", "open")
        clues.append(
            {
                "text": item["text"],
                "letters": len(item["answer"]),
                "status": status,
                "hint": item["answer"][0] if progress.get("hinted") else None,
                "answer": item["answer"] if status != "open" else None,
            }
        )
    return {
        "board": summary(c, run.player),
        "clues": clues,
        "score": run.score,
        "finished": bool(run.finished),
    }


@require_POST
@transaction.atomic
def play(request, pk):
    c = Challenge.objects.select_related("owner").filter(pk=pk).first()
    if not c:
        return fail("This board is no longer available.", 404)
    try:
        body = payload(request)
    except ValueError as exc:
        return fail(str(exc))
    action = body.get("action")
    if action != "start" and body.get("edition") != c.edition:
        return fail("The author published a new edition. Reopen this board.", 409)
    if not request.user.is_authenticated:
        if action != "start":
            return fail("Open the board to start a round.", 403)
        user = User.objects.create_user(username="guest:" + uuid.uuid4().hex)
        login(request, user)
    run, _ = Run.objects.get_or_create(
        challenge=c, edition=c.edition, player=request.user
    )
    feedback = ""
    if action != "start":
        i = body.get("index")
        if (
            action not in ("guess", "hint", "reveal")
            or type(i) is not int
            or not 0 <= i < len(c.clues)
        ):
            return fail("Choose a valid clue and action.")
        answer = c.clues[i]["answer"]
        record = run.progress.setdefault(str(i), {})
        if "status" not in record:
            if action == "hint":
                record["hinted"] = True
                feedback = f"The answer begins with {answer[0]}."
            elif action == "reveal":
                record["status"] = "revealed"
                feedback = f"The answer was {answer}."
            else:
                guess = body.get("word")
                if not isinstance(guess, str) or guess.strip().upper() != answer:
                    return JsonResponse(
                        {
                            **state(run),
                            "feedback": "That word doesn’t fit this clue. Try again.",
                            "correct": False,
                            "csrf": get_token(request),
                        }
                    )
                record["status"] = "solved"
                points = 60 if record.get("hinted") else 100
                run.score += points
                feedback = f"{answer} is right. +{points} points."
            if all(
                "status" in run.progress.get(str(j), {}) for j in range(len(c.clues))
            ):
                run.finished = timezone.now()
            run.save()
    return JsonResponse(
        {**state(run), "feedback": feedback, "csrf": get_token(request)}
    )


@require_GET
def rankings(request, pk):
    c = Challenge.objects.filter(pk=pk).first()
    if not c:
        return fail("This board is no longer available.", 404)
    runs = (
        Run.objects.filter(challenge=c, edition=c.edition, finished__isnull=False)
        .exclude(player__username__startswith="guest:")
        .exclude(player_id=c.owner_id)
        .select_related("player")
        .order_by("-score", "finished", "pk")
    )
    return JsonResponse(
        {
            "items": [
                {"name": display(run.player), "score": run.score} for run in runs[:25]
            ]
        }
    )
