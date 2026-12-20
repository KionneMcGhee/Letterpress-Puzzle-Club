from unittest.mock import patch
from django.contrib.auth import get_user_model
from django.test import Client, TestCase, override_settings
from .models import Challenge, Run
from .rules import validate_challenge


class ClubTests(TestCase):
    def setUp(self):
        self.board = Challenge.objects.get(title="The Glasshouse")
        self.path = f"/api/boards/{self.board.pk}/play"

    def post(self, path, data=None, client=None):
        return (client or self.client).post(
            path, data or {}, content_type="application/json"
        )

    def account(self, name="PuzzleSetter", client=None):
        return self.post(
            "/api/account/register",
            {"name": name, "password": "a-test-password"},
            client,
        )

    def action(self, action, index=0, word=None, client=None):
        return self.post(
            self.path,
            {"action": action, "edition": 1, "index": index, "word": word},
            client,
        )

    def form(self):
        return {
            "title": "Green room",
            "grid": self.board.grid,
            "color": "moss",
            "description": "Two botanical clues",
            "clues": self.board.clues[:2],
        }

    def test_every_seed_has_traceable_answers(self):
        self.assertEqual(Challenge.objects.count(), 4)
        for item in Challenge.objects.all():
            validate_challenge(
                {"title": item.title, "grid": item.grid, "clues": item.clues}
            )

    def test_catalog_and_open_round_keep_answers_private(self):
        self.assertNotIn("clues", self.client.get("/api/boards").json()["items"][0])
        game = self.action("start").json()
        self.assertTrue(
            all(c["answer"] is None and c["hint"] is None for c in game["clues"])
        )

    def test_local_account_sign_in_and_logout(self):
        self.assertEqual(self.account().status_code, 200)
        self.assertTrue(self.client.get("/api/session").json()["user"]["isMember"])
        self.post("/api/account/logout")
        self.assertFalse(self.client.get("/api/session").json()["user"]["isMember"])
        bad = self.post(
            "/api/account/login", {"name": "PuzzleSetter", "password": "incorrect"}
        )
        self.assertEqual(bad.status_code, 401)
        good = self.post(
            "/api/account/login",
            {"name": "pUzzlesetter", "password": "a-test-password"},
        )
        self.assertEqual(good.json()["user"]["name"], "PuzzleSetter")

    def test_dup_name_is_rejected_case_insensitively(self):
        self.account()
        self.assertEqual(self.account("puzzlesetter", Client()).status_code, 409)

    def test_short_password_or_invalid_name_is_rejected(self):
        self.assertEqual(
            self.post(
                "/api/account/register", {"name": "x:", "password": "long-password"}
            ).status_code,
            400,
        )
        self.assertEqual(
            self.post(
                "/api/account/register", {"name": "Player", "password": "123"}
            ).status_code,
            400,
        )

    def test_csrf_required_and_rotates_on_guest_start(self):
        c = Client(enforce_csrf_checks=True)
        self.assertEqual(
            c.post(
                self.path, {"action": "start"}, content_type="application/json"
            ).status_code,
            403,
        )
        token = c.get("/api/session").json()["csrf"]
        started = c.post(
            self.path,
            {"action": "start"},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(started.status_code, 200)
        again = c.post(
            self.path,
            {"action": "hint", "index": 0, "edition": 1},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=started.json()["csrf"],
        )
        self.assertEqual(again.status_code, 200)

    def test_wrong_guess_then_correct_retry_never_double_scores(self):
        self.action("start")
        self.assertFalse(self.action("guess", word="frond").json()["correct"])
        self.assertEqual(self.action("guess", word=" fern ").json()["score"], 100)
        self.assertEqual(self.action("guess", word="FERN").json()["score"], 100)

    def test_hint_reveal_resume_and_completion(self):
        self.account()
        self.action("start")
        self.assertEqual(self.action("hint").json()["clues"][0]["hint"], "F")
        self.assertEqual(self.action("guess", word="FERN").json()["score"], 60)
        self.action("reveal", 1)
        resumed = self.action("start").json()
        self.assertEqual(resumed["clues"][1]["answer"], "ROSE")
        self.assertEqual(self.action("guess", 1, "rose").json()["score"], 60)
        self.action("guess", 2, "vine")
        result = self.action("guess", 3, "moss").json()
        self.assertTrue(result["finished"])
        self.assertEqual(result["score"], 260)
        ranks = self.client.get(f"/api/boards/{self.board.id}/ranking").json()
        self.assertEqual(ranks["items"], [{"name": "PuzzleSetter", "score": 260}])

    def test_guest_registration_keeps_round(self):
        self.action("start")
        self.action("guess", word="fern")
        self.account()
        self.assertEqual(self.action("start").json()["score"], 100)
        self.assertEqual(Run.objects.count(), 1)

    def test_new_player_can_solve_another_players_board(self):
        self.account()
        created = self.post("/api/boards", self.form()).json()
        other = Client()
        self.account("Solver", other)
        target = f"/api/boards/{created['id']}/play"
        self.post(target, {"action": "start"}, other)
        for i, answer in enumerate(["FERN", "ROSE"]):
            result = self.post(
                target,
                {"action": "guess", "index": i, "edition": 1, "word": answer},
                other,
            )
        self.assertEqual(result.json()["score"], 200)
        self.assertTrue(result.json()["finished"])

    def test_guests_cannot_publish(self):
        self.action("start")
        self.assertEqual(self.post("/api/boards", self.form()).status_code, 403)

    def test_untraceable_duplicate_short_and_malformed_clues(self):
        self.account()
        for bad in ["KYOTO", "AA", "F3RN", "ROSE"]:
            f = self.form()
            f["clues"][0] = {"text": "Invalid", "answer": bad}
            self.assertEqual(self.post("/api/boards", f).status_code, 400)
        self.assertEqual(
            self.post("/api/boards", {**self.form(), "grid": [["a"]]}).status_code, 400
        )

    def test_owner_update_delete_and_stale_edition(self):
        self.account()
        item = self.post("/api/boards", self.form()).json()
        path = f"/api/boards/{item['id']}"
        self.assertTrue(self.client.get(path).json()["mine"])
        other = Client()
        self.account("OtherSetter", other)
        self.assertEqual(other.get(path).status_code, 403)
        self.assertEqual(
            other.delete(
                path, {"edition": 1}, content_type="application/json"
            ).status_code,
            403,
        )
        changed = self.client.put(
            path,
            {**self.form(), "title": "New edition", "edition": 1},
            content_type="application/json",
        )
        self.assertEqual(changed.json()["edition"], 2)
        self.assertEqual(
            self.post(
                path + "/play",
                {"action": "guess", "edition": 1, "index": 0, "word": "fern"},
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.delete(
                path, {"edition": 1}, content_type="application/json"
            ).status_code,
            409,
        )
        self.assertEqual(
            self.client.delete(
                path, {"edition": 2}, content_type="application/json"
            ).status_code,
            200,
        )
        self.assertEqual(self.client.get(path).status_code, 404)

    def test_bad_index_and_action_return_validation_error(self):
        self.action("start")
        self.assertEqual(self.action("guess", 999, "fern").status_code, 400)
        self.assertEqual(self.action("invalid").status_code, 400)

    def test_author_and_guests_do_not_rank(self):
        self.account()
        item = self.post("/api/boards", self.form()).json()
        target = f"/api/boards/{item['id']}"
        for player in [self.client, Client()]:
            self.post(target + "/play", {"action": "start"}, player)
            for i in [0, 1]:
                self.post(
                    target + "/play",
                    {"action": "reveal", "index": i, "edition": 1},
                    player,
                )
        self.assertEqual(self.client.get(target + "/ranking").json()["items"], [])

    def test_firebase_is_optional_and_fails_closed(self):
        self.assertIsNone(self.client.get("/api/session").json()["firebase"])
        self.assertEqual(
            self.post("/api/account/google", {"token": "bad"}).status_code, 400
        )

    @override_settings(
        FIREBASE={
            "apiKey": "example",
            "authDomain": "a.example",
            "appId": "sample",
            "projectId": "club",
        }
    )
    def test_google_token_rejects_foreign_project(self):
        import base64, json

        encoded = base64.urlsafe_b64encode(
            json.dumps({"aud": "elsewhere", "iss": "wrong"}).encode()
        ).decode()
        self.assertEqual(
            self.post(
                "/api/account/google", {"token": "x." + encoded + ".y"}
            ).status_code,
            400,
        )

    @patch(
        "letterpress.views.firebase_user",
        return_value={"localId": "verified-123", "displayName": "Cloud Player"},
    )
    def test_verified_firebase_identity_reuses_account(self, verify):
        for _ in range(2):
            self.assertEqual(
                self.post("/api/account/google", {"token": "verified"}).json()["user"][
                    "name"
                ],
                "Cloud Player",
            )
            self.post("/api/account/logout")
        self.assertEqual(
            get_user_model().objects.filter(username__startswith="google:").count(), 1
        )

    def test_normal_entrypoint_and_browser_assets(self):
        for path in [
            "/",
            "/assets/app.js",
            "/assets/style.css",
            "/assets/solver.js",
            "/assets/vendor/react.min.js",
            "/assets/vendor/react-dom.min.js",
        ]:
            response = self.client.get(path)
            self.assertEqual(response.status_code, 200, path)
            response.close()
