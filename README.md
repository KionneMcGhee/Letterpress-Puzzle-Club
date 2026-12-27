# Letterpress Puzzle Club

Letterpress turns a four-by-four word board into a challenge one player can write for another. The puzzle setter supplies a clue for each hidden word. Players can trace adjacent tiles, including diagonals, or type an answer. The club starts with four hand-built boards.

[![Puzzle rules](https://github.com/KionneMcGhee/Letterpress-Puzzle-Club/actions/workflows/club.yml/badge.svg)](https://github.com/KionneMcGhee/Letterpress-Puzzle-Club/actions/workflows/club.yml)

[Two-player demo](#two-player-walkthrough) · [Server code](letterpress/views.py) · [Data model](letterpress/models.py) · [Test cases](letterpress/tests.py)

## How a score stays fair

A player solves one clue, loses the connection and submits the same answer again. The server must restore progress without awarding points twice. A second problem arises when the author edits the puzzle mid-round. Letterpress treats each revision as a separate competition.

```mermaid
flowchart LR
    UI[React board] -->|guess and edition| API[Django]
    API --> Rules[Validate board and move]
    Rules -->|atomic update| DB[(SQLite)]
    DB -->|saved round| API
    API -->|score and progress| UI
```

| Case | Enforced rule | Where to look |
| --- | --- | --- |
| A player retries an answer | Scoring follows saved progress | [Round handling](letterpress/views.py) |
| An author changes a clue | The new edition gets its own scores | [Unique run constraint](letterpress/models.py) |
| A setter publishes an invalid clue | Its answer must trace a valid tile path | [Board validation](letterpress/rules.py) |
| A word uses a multi-letter tile | The solver consumes the tile once | [Tile tests](tests/tiles.test.cjs) |

The project builds a local multiplayer experience around the supplied word solvers. The default setup uses local accounts. The **19 Django tests** and **3 JavaScript tests** cover the core rules, including retry behavior and stale editions. Optional identity-provider tests use controlled inputs and do not sign into a live account.

## Run the full app on a Mac

1. Extract the entire ZIP into a folder where you can save files.
2. Double-click **Start_Letterpress.command**. The launcher uses Python 3.12 or newer, opens Letterpress in your default browser, and stores the club’s data in this folder.
3. Choose **Play board** for a guest round or **Sign in → New here? Create an account** to publish boards and appear on leaderboards.

Keep the launcher window open while you play. To stop the server, press Control-C in that window. Opening the launcher again restores the same club. If Finder opens the launcher as text or your Mac requests additional confirmation, open Terminal in the extracted folder and run `python3 launch.py`.

The launcher normally uses **http://127.0.0.1:8714/**. It prints the actual address if that port is busy. Each installation maintains its own club. To demonstrate two players on one Mac, use two browser profiles or sign out between turns. The server listens only on this computer.

The ZIP includes the Python dependencies, compiled React interface, and fonts. The default app works offline. For a quick round without Python, open **Letterpress_Practice.html** in a browser. This edition includes the four curated boards, hints, reveals, and browser-local progress. Use the full app for accounts, shared boards, editing, and ranked scores.

## Two-player walkthrough

1. Register a player called **SetterOne** and choose **Create board**.
2. Enter **Garden Path** for the title. The editor opens with a valid sample grid and two editable clues. Leave them in place and choose **Publish board**. The new board appears under **My boards**.
3. Sign out and create a second account. Find **Garden Path** on the puzzle shelf and play it. For the first clue, trace F → E → R → N. Select **Check word**, then **Next open clue**. Request a hint on the second clue and enter **ROSE**.
4. The finished round earns **160 of 200 points**. The second player appears on this board’s leaderboard. Reopening the board shows the saved round.
5. Sign back in as the setter. Open **My boards → Edit board** to revise the clues. Saving creates a new edition and starts a fresh leaderboard. The delete control asks for confirmation.

## Rules

Each clue has one accepted word. Guesses ignore capitalization and surrounding whitespace. A player can retry a misspelling as often as needed. Tiles may touch at an edge or corner, and each tile may appear once in a single word. A Qu tile contributes both letters.

An unaided solution earns 100 points. A first-letter hint changes the maximum for that clue to 60. Revealing it closes the clue for zero. Players may switch between clues. Each player gets one scored round per edition. A board ranks up to 25 signed-in finishers by points, then by earliest finish. The author can test their own puzzle. Only other players appear in its rankings.

## Implementation

- **React and JavaScript** render the shelf, player, authoring form, and account dialogs. Node.js and TypeScript compile the JSX during development. The browser loads the bundled files directly.
- **Django and SQLite** manage local accounts, sessions, the challenge catalog, editions, and saved rounds. The server checks board ownership on each edit, validates every clue and answer, and records scoring changes atomically.
- **The starter Boggle solvers** validate submitted words in Python and show adjacent tile paths in JavaScript. The same JavaScript solver handles multi-letter tiles.
- **The local data folder** is `.local/`. It contains the database and a generated session key. Keep this folder with the installation to preserve its player accounts and boards.

## Optional Firebase Google sign-in

Local accounts are enabled in the delivered build. To enable Google sign-in for a Firebase project you control, register a Web app, enable the Google provider under Authentication, and authorize the hostname used to open the app. For local testing you can add **localhost** and open the launcher's port at **http://localhost:8714/**. Use the actual port printed by the launcher.

Copy `firebase.web.example.json` to `firebase.web.json`, fill in the four public Web app configuration values, and restart the launcher. The account dialog will then offer **Continue with Google**. This path requires an internet connection. Django exchanges a verified Firebase identity for a local session. The full app uses the same database and gameplay rules with either sign-in method. Provider setup and live account verification belong to the chosen Firebase project.

Firebase documentation: https://firebase.google.com/docs/auth/web/google-signin

## Build and test

Run these commands from the extracted project with Python 3.12+ and Node.js 18+:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install --no-index --find-links wheels -r requirements.txt
.venv/bin/python manage.py test
node --test tests/tiles.test.cjs
```

On Windows, use `.venv\Scripts\python.exe` for the virtual environment commands. To rebuild after editing JSX or CSS, run `npm install` and then `npm run build` with Python 3 available. The shipped build runs without npm installation. The GitHub Actions workflow runs both suites on pushes and pull requests.

The application source is under `frontend/`, `web/`, and `letterpress/`. The included pitch is `Letterpress_One_Pager.pdf`. React and font license notices are in `web/vendor/`. Python distribution licenses are included inside their wheels.
