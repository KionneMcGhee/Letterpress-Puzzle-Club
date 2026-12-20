const { useState, useEffect, useRef } = React;
let csrf = "";
async function api(path, method = "GET", data) {
  if (window.practiceMode) return practiceStore(path, method, data);
  const res = await fetch("/api/" + path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-CSRFToken": csrf },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  let result;
  try {
    result = await res.json();
  } catch {
    throw new Error("The puzzle server is unavailable. Reopen the launcher and refresh.");
  }
  if (!res.ok) throw new Error(result.error || "The request could not be completed.");
  if (result.csrf) csrf = result.csrf;
  return result;
}
function go(path) {
  location.hash = path;
}
function useRoute() {
  const read = () => location.hash.slice(1) || "shelf";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    function change() {
      setRoute(read());
      window.scrollTo(0, 0);
    }
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return route;
}
const glyph = {
  arrow: (
    <>
      <path d="M4 12h15m-6-6 6 6-6 6" />
    </>
  ),
  back: (
    <>
      <path d="M20 12H5m6-6-6 6 6 6" />
    </>
  ),
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  bulb: (
    <>
      <path d="M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7l-1 2H9zM9 21h6" />
    </>
  ),
  book: (
    <>
      <path d="M4 5h7l1 2 1-2h7v14h-7l-1 1-1-1H4zM12 7v11" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="7" r="3.5" />
      <path d="M5 21v-2a7 7 0 0 1 14 0v2" />
    </>
  ),
  search: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="m15 15 6 6" />
    </>
  ),
  check: <path d="m4 12 5 5L20 6" />,
  medal: (
    <>
      <circle cx="12" cy="9" r="6" />
      <path d="m8 14-2 7 6-3 6 3-2-7" />
    </>
  ),
};
function Icon({ name, size = 18 }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyph[name]}
    </svg>
  );
}
function Brand() {
  return (
    <a href="#shelf" className="brand" aria-label="Letterpress home">
      <span className="mark" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>
      Letterpress<span className="brand-period">.</span>
    </a>
  );
}
function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const node = ref.current;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <div className="row">
          <h2>{title}</h2>
          <button aria-label="Close dialog" className="icon" onClick={close}>
            <Icon name="close" />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
function Rules({ close }) {
  return (
    <Modal title="How to play" close={close}>
      <ol className="rules">
        <li>
          <b>Read the clue.</b> Find its answer hidden on the four-by-four board.
        </li>
        <li>
          <b>Trace or type.</b> Move horizontally, vertically, or diagonally. Each tile can appear
          once per word. Tap the last tile again to undo it.
        </li>
        <li>
          <b>Check your word.</b> A correct answer earns 100 points. Guess as often as you like.
        </li>
        <li>
          <b>Ask for a hint.</b> See the first letter and earn up to 60 points. Revealing the answer
          closes that clue for zero points.
        </li>
      </ol>
      <p className="muted">
        Finish every clue to see your score.{" "}
        {window.practiceMode
          ? "Practice scores stay in this browser."
          : "Signed-in players can rank on boards made by other authors."}
      </p>
      <button className="primary" onClick={close}>
        Got it
      </button>
    </Modal>
  );
}
let firebasePromise;
function firebaseSdk(config) {
  if (!firebasePromise)
    firebasePromise = Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
    ])
      .then(([app, auth]) => ({ auth, instance: auth.getAuth(app.initializeApp(config)) }))
      .catch((e) => {
        firebasePromise = null;
        throw e;
      });
  return firebasePromise;
}
function Account({ user, config, done, close }) {
  const [mode, setMode] = useState("login"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sdk, setSdk] = useState(null);
  useEffect(() => {
    if (config)
      firebaseSdk(config)
        .then(setSdk)
        .catch(() => setError("Google sign-in could not load. Local sign-in is available."));
  }, [config]);
  async function submit(action, body) {
    setBusy(true);
    setError("");
    try {
      const data = await api("account/" + action, "POST", body);
      await done(data.user);
      close();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function google() {
    setBusy(true);
    setError("");
    try {
      const result = await sdk.auth.signInWithPopup(
        sdk.instance,
        new sdk.auth.GoogleAuthProvider()
      );
      const token = await result.user.getIdToken();
      await sdk.auth.signOut(sdk.instance);
      await submit("google", { token });
    } catch (e) {
      setError("Google sign-in did not finish. You can try again.");
      setBusy(false);
    }
  }
  return (
    <Modal
      title={user.isMember ? "Player account" : mode === "login" ? "Welcome back" : "Join the club"}
      close={close}
    >
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {user.isMember ? (
        <>
          <p>
            Signed in as <b>{user.name}</b>.
          </p>
          <button className="secondary" disabled={busy} onClick={() => submit("logout", {})}>
            Sign out
          </button>
        </>
      ) : (
        <>
          <p className="muted">Save your scores and publish boards for other players.</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              submit(mode, { name: f.get("name"), password: f.get("password") });
            }}
          >
            <label>
              Player name
              <input
                name="name"
                required
                maxLength="22"
                autoComplete="username"
                placeholder="Your player name"
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                maxLength="200"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder={mode === "register" ? "At least 8 characters" : "Your password"}
              />
            </label>
            <button disabled={busy} className="primary full">
              {mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>
          {config && (
            <button className="secondary full" disabled={!sdk || busy} onClick={google}>
              Continue with Google
            </button>
          )}
          <button
            className="textbtn auth-switch"
            onClick={() => {
              setError("");
              setMode(mode === "login" ? "register" : "login");
            }}
          >
            {mode === "login" ? "New here? Create an account" : "Already a player? Sign in"}
          </button>
        </>
      )}
    </Modal>
  );
}
function BoardArt({ board, large = false }) {
  return (
    <div aria-hidden="true" className={"art theme-" + board.color + (large ? " art-large" : "")}>
      <div className="contour" />
      <div className="paper-grid">
        {board.grid.flat().map((c, i) => (
          <span key={i}>{c}</span>
        ))}
      </div>
      <span className="print-code">LP / {String(board.id).padStart(3, "0")}</span>
    </div>
  );
}
function TileCard({ board, mine }) {
  return (
    <article className="card">
      <a className="cover" href={"#play/" + board.id} aria-label={"Play " + board.title}>
        <BoardArt board={board} />
      </a>
      <div className="cardbody">
        <div className="eyebrow">
          {board.count} CLUES <span> / </span> 4 × 4
        </div>
        <h3>
          <a href={"#play/" + board.id}>{board.title}</a>
        </h3>
        <div className="row card-foot">
          <span>{board.author}</span>
          {mine ? (
            <a className="textbtn" href={"#edit/" + board.id}>
              Edit board
            </a>
          ) : (
            <a className="circle" href={"#play/" + board.id} aria-label={"Open " + board.title}>
              <Icon name="arrow" size={16} />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
function Shelf({ items, mine, user, signIn }) {
  const [search, setSearch] = useState("");
  const featured = !mine && !search ? items.find((b) => b.author === "Puzzle desk") : null;
  const filtered = items.filter(
    (b) =>
      (!mine || b.mine) &&
      b.id !== featured?.id &&
      [b.title, b.author, b.description].join(" ").toLowerCase().includes(search.toLowerCase())
  );
  return (
    <>
      {featured && (
        <section className="feature">
          <div className="feature-copy">
            <div className="eyebrow green">
              <span className="dot" /> PUZZLE DESK PICK
            </div>
            <h1>{featured.title}</h1>
            <p>{featured.description}</p>
            <div className="feature-actions">
              <a className="primary" href={"#play/" + featured.id}>
                Play board <Icon name="arrow" />
              </a>
              <span className="meta">
                {featured.count} clues <span>·</span> 4 × 4 grid
              </span>
            </div>
          </div>
          <BoardArt board={featured} large />
        </section>
      )}
      <section className="shelf-section">
        <div className="section-head">
          <div>
            {mine ? <h1>My boards</h1> : <h2>{search ? "Search results" : "The puzzle shelf"}</h2>}
            <p className="muted">
              {mine
                ? "Boards you’ve published in the club."
                : search
                ? "Boards matching your search."
                : "Choose a board and follow the clues."}
            </p>
          </div>
          <label className="search">
            <Icon name="search" size={16} />
            <input
              aria-label="Search boards"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search boards"
            />
          </label>
        </div>
        <div className="cards">
          {filtered.map((b) => (
            <TileCard key={b.id} board={b} mine={mine} />
          ))}
        </div>
        {!filtered.length && (
          <div className="empty">
            <Icon name="grid" size={30} />
            <h3>
              {search
                ? "No matching boards"
                : mine
                ? "Your first board starts here"
                : "The shelf is empty"}
            </h3>
            {search ? (
              <button className="secondary" onClick={() => setSearch("")}>
                Clear search
              </button>
            ) : (
              <button className="primary" onClick={() => (user.isMember ? go("create") : signIn())}>
                {user.isMember ? "Create a board" : "Sign in to create a board"}
              </button>
            )}
          </div>
        )}
      </section>
    </>
  );
}
function Leaderboard({ id }) {
  const [rows, setRows] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    api("boards/" + id + "/ranking")
      .then((x) => setRows(x.items))
      .catch((e) => setError(e.message));
  }, [id]);
  return (
    <div className="leader">
      <div className="eyebrow green">
        <Icon name="medal" size={16} /> BOARD LEADERBOARD
      </div>
      {error ? (
        <p role="alert">{error}</p>
      ) : rows === null ? (
        <p>Loading scores…</p>
      ) : rows.length ? (
        <ol>
          {rows.map((r, i) => (
            <li key={i}>
              <span>
                {i + 1}. {r.name}
              </span>
              <b>{r.score} pts</b>
            </li>
          ))}
        </ol>
      ) : (
        <p className="muted">The first ranked finish is still up for grabs.</p>
      )}
    </div>
  );
}
function Play({ id, user, signIn }) {
  const [game, setGame] = useState(null),
    [index, select] = useState(0),
    [word, setWord] = useState(""),
    [path, setPath] = useState([]),
    [msg, setMsg] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [confirm, setConfirm] = useState(false);
  useEffect(() => {
    let active = true;
    api("boards/" + id + "/play", "POST", { action: "start" })
      .then((g) => {
        if (active) {
          setGame(g);
          select(
            Math.max(
              0,
              g.clues.findIndex((c) => c.status === "open")
            )
          );
        }
      })
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [id, user.name]);
  const clear = () => {
    setWord("");
    setPath([]);
  };
  function switchTo(i) {
    select(i);
    clear();
    setMsg("");
    setError("");
  }
  async function act(action) {
    setBusy(true);
    setError("");
    try {
      const g = await api("boards/" + id + "/play", "POST", {
        action,
        index,
        word,
        edition: game.board.edition,
      });
      setGame(g);
      setMsg(g.feedback);
      if (action !== "hint" && g.correct !== false) clear();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  function tile(i) {
    let p = path.slice();
    const last = p.at(-1);
    if (last === i) p.pop();
    else {
      if (p.includes(i)) {
        setMsg("Each tile can be used once per word.");
        return;
      }
      if (
        last !== undefined &&
        (Math.abs(Math.floor(last / 4) - Math.floor(i / 4)) > 1 ||
          Math.abs((last % 4) - (i % 4)) > 1)
      ) {
        setMsg("Choose a tile touching your last tile.");
        return;
      }
      p.push(i);
    }
    setPath(p);
    setWord(p.map((j) => game.board.grid.flat()[j]).join(""));
    setMsg("");
  }
  if (!game)
    return (
      <div className="empty" role="status">
        {error || "Opening board…"} <a href="#shelf">Back to shelf</a>
      </div>
    );
  const board = game.board,
    clue = game.clues[index],
    done = clue.status !== "open",
    count = game.clues.filter((c) => c.status !== "open").length;
  const shown = done
    ? (LetterpressTiles.findWord(board.grid, clue.answer) || []).map(([r, c]) => 4 * r + c)
    : path;
  return (
    <>
      <a className="back" href="#shelf">
        <Icon name="back" size={15} /> Puzzle shelf
      </a>
      <div className="game-head">
        <div>
          <div className="eyebrow green">
            BOARD {String(id).padStart(3, "0")} / {board.author}
          </div>
          <h1>{board.title}</h1>
        </div>
        <div className="score">
          <strong>{game.score}</strong>
          <span>POINTS</span>
        </div>
      </div>
      <div className="play-layout">
        <div>
          <div className={"playing-board theme-" + board.color}>
            <div className="live-grid">
              {board.grid.flat().map((c, i) => (
                <button
                  key={i}
                  className={shown.includes(i) ? "selected" : ""}
                  disabled={done || busy}
                  onClick={() => tile(i)}
                  aria-label={c + ", row " + (Math.floor(i / 4) + 1) + ", column " + ((i % 4) + 1)}
                  aria-pressed={shown.includes(i)}
                >
                  {c}
                  {shown.includes(i) && <small>{shown.indexOf(i) + 1}</small>}
                </button>
              ))}
            </div>
          </div>
          <p className="under">Tap adjacent letters in any direction, or type your answer.</p>
        </div>
        <section className="clue-panel">
          <div className="row">
            <span className="eyebrow">CLUE BOOK</span>
            <span className="meta">
              {count} of {game.clues.length} closed
            </span>
          </div>
          <div className="clue-tabs" aria-label="Choose a clue">
            {game.clues.map((c, i) => (
              <button
                key={i}
                disabled={busy}
                aria-current={index === i ? "step" : undefined}
                className={index === i ? "now" : ""}
                aria-label={"Clue " + (i + 1) + ", " + c.status}
                onClick={() => switchTo(i)}
              >
                {c.status === "solved" ? (
                  <Icon name="check" size={14} />
                ) : c.status === "revealed" ? (
                  "◇"
                ) : (
                  i + 1
                )}
              </button>
            ))}
          </div>
          <div className="eyebrow green">
            CLUE {String(index + 1).padStart(2, "0")} / {clue.letters} LETTERS
          </div>
          <h2>{clue.text}</h2>
          {clue.hint && (
            <p className="hint">
              First letter <b>{clue.hint}</b>
            </p>
          )}
          {done ? (
            <div className="answered">
              <div className="eyebrow">{clue.status === "solved" ? "SOLVED" : "REVEALED"}</div>
              <strong>{clue.answer}</strong>
            </div>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act("guess");
              }}
            >
              <label>
                Your answer
                <input
                  autoComplete="off"
                  spellCheck="false"
                  maxLength="32"
                  value={word}
                  onChange={(e) => {
                    setWord(e.target.value);
                    setPath([]);
                    setMsg("");
                  }}
                  placeholder="Enter a word"
                />
              </label>
              <button className="primary full" disabled={busy || !word.trim()}>
                Check word <Icon name="arrow" />
              </button>
              <div className="helpers">
                <button
                  type="button"
                  className="textbtn"
                  disabled={busy || !!clue.hint}
                  onClick={() => act("hint")}
                >
                  <Icon name="bulb" size={15} /> {clue.hint ? "Hint used" : "Get hint"}
                </button>
                <button
                  type="button"
                  className="textbtn"
                  disabled={busy}
                  onClick={() => setConfirm(true)}
                >
                  Reveal answer
                </button>
              </div>
            </form>
          )}
          <p className="feedback" role="status">
            {error || msg}
          </p>
          {done && !game.finished && (
            <button
              className="primary"
              onClick={() => switchTo(game.clues.findIndex((c) => c.status === "open"))}
            >
              Next open clue <Icon name="arrow" />
            </button>
          )}
          {game.finished && (
            <div className="finish">
              <h3>Board complete</h3>
              <p>
                {game.score} of {game.clues.length * 100} points ·{" "}
                {game.clues.filter((c) => c.status === "solved").length} solved
              </p>
              {!window.practiceMode && !user.isMember && (
                <button className="textbtn" onClick={signIn}>
                  Create an account to keep this score
                </button>
              )}
              <a href="#shelf" className="primary">
                Find another board <Icon name="arrow" />
              </a>
            </div>
          )}
        </section>
      </div>
      {game.finished && !window.practiceMode && <Leaderboard key={user.name} id={id} />}
      {confirm && (
        <Modal title="Reveal this answer?" close={() => setConfirm(false)}>
          <p>This closes clue {index + 1} for zero points. You can still solve the other clues.</p>
          <div className="buttons">
            <button className="secondary" onClick={() => setConfirm(false)}>
              Keep playing
            </button>
            <button className="primary" disabled={busy} onClick={() => act("reveal")}>
              Reveal answer
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function Editor({ id, items, refresh, user, signIn }) {
  const base = items.find((b) => b.author === "Puzzle desk") || items[0];
  const [form, setForm] = useState(() => ({
    title: "",
    description: "",
    color: "moss",
    grid: base.grid.map((row) => row.slice()),
    clues: [
      { text: "A frond unfurls from this plant.", answer: "FERN" },
      { text: "A bloom with a thorny stem.", answer: "ROSE" },
    ],
  }));
  const [ready, setReady] = useState(!id),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [remove, setRemove] = useState(false);
  useEffect(() => {
    let active = true;
    if (id && user.isMember)
      api("boards/" + id)
        .then((v) => {
          if (active) {
            setForm(v);
            setReady(true);
          }
        })
        .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [id, user.name]);
  if (!user.isMember)
    return (
      <section className="empty">
        <h1>Make a board</h1>
        <p>Sign in to publish a puzzle with your own board and clues.</p>
        <button className="primary" onClick={signIn}>
          Sign in
        </button>
      </section>
    );
  if (!ready) return <p role="status">{error || "Opening your board…"}</p>;
  function set(key, value) {
    setForm((f) => ({ ...f, [key]: value }));
    setError("");
  }
  function changeClue(index, key, value) {
    set(
      "clues",
      form.clues.map((c, i) => (i === index ? { ...c, [key]: value } : c))
    );
  }
  async function save(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      await api(id ? "boards/" + id : "boards", id ? "PUT" : "POST", form);
      await refresh();
      go("mine");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function del() {
    setBusy(true);
    try {
      await api("boards/" + id, "DELETE", { edition: form.edition });
      await refresh();
      go("mine");
    } catch (e) {
      setError(e.message);
      setRemove(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <a href="#mine" className="back">
        <Icon name="back" size={15} /> My boards
      </a>
      <div className="page-title">
        <div className="eyebrow green">PUZZLE WORKSHOP</div>
        <h1>{id ? "Edit your board" : "Make a board"}</h1>
        <p className="muted">
          {id
            ? "Saving publishes a new edition with a fresh leaderboard."
            : "Start with the sample letters and clues, or replace them with your own."}
        </p>
      </div>
      <form className="editor" onSubmit={save}>
        <div className="editor-sheet">
          <h2>The board</h2>
          <label>
            Title
            <input
              required
              maxLength="64"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="Name your puzzle"
            />
          </label>
          <label>
            Description <small>(optional)</small>
            <textarea
              rows="2"
              maxLength="180"
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="Give players a sense of the theme."
            />
          </label>
          <label>
            Cover color
            <select value={form.color} onChange={(e) => set("color", e.target.value)}>
              {Object.entries({
                moss: "Greenhouse",
                night: "Midnight",
                clay: "Terracotta",
                blue: "Harbor blue",
              }).map(([v, n]) => (
                <option value={v} key={v}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <fieldset>
            <legend>Letter tiles</legend>
            <p className="muted">
              Use one letter per tile, or Qu. Each answer needs a connected path.
            </p>
            <div className={"edit-grid theme-" + form.color}>
              {form.grid.flat().map((val, i) => (
                <input
                  key={i}
                  aria-label={"Tile " + (i + 1)}
                  value={val}
                  required
                  maxLength="2"
                  pattern="[A-Za-z]|[Qq][Uu]"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) =>
                    set(
                      "grid",
                      form.grid.map((row, r) =>
                        row.map((c, col) => (r * 4 + col === i ? e.target.value.toUpperCase() : c))
                      )
                    )
                  }
                />
              ))}
            </div>
          </fieldset>
        </div>
        <div className="editor-sheet">
          <div className="row">
            <h2>The clues</h2>
            <span className="meta">{form.clues.length} / 8</span>
          </div>
          {form.clues.map((c, i) => (
            <div className="edit-clue" key={i}>
              <div className="row">
                <span className="eyebrow">CLUE {String(i + 1).padStart(2, "0")}</span>
                {form.clues.length > 2 && (
                  <button
                    type="button"
                    className="textbtn"
                    onClick={() =>
                      set(
                        "clues",
                        form.clues.filter((_, j) => j !== i)
                      )
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
              <label>
                Clue text
                <input
                  required
                  maxLength="140"
                  value={c.text}
                  onChange={(e) => changeClue(i, "text", e.target.value)}
                />
              </label>
              <label>
                Answer
                <input
                  required
                  minLength="3"
                  maxLength="32"
                  pattern="[a-zA-Z]+"
                  value={c.answer}
                  onChange={(e) => changeClue(i, "answer", e.target.value.toUpperCase())}
                />
              </label>
            </div>
          ))}
          {form.clues.length < 8 && (
            <button
              className="secondary"
              type="button"
              onClick={() => set("clues", [...form.clues, { text: "", answer: "" }])}
            >
              <Icon name="plus" /> Add clue
            </button>
          )}
        </div>
        <div className="editor-actions">
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="row">
            <div className="buttons">
              <button className="primary" disabled={busy}>
                {id ? "Save new edition" : "Publish board"} <Icon name="arrow" />
              </button>
              <a className="textbtn" href="#mine">
                Cancel
              </a>
            </div>
            {id && (
              <button type="button" className="textbtn danger" onClick={() => setRemove(true)}>
                Delete board
              </button>
            )}
          </div>
        </div>
      </form>
      {remove && (
        <Modal title="Delete this board?" close={() => setRemove(false)}>
          <p>“{form.title}” and its scores will be removed from the club.</p>
          <div className="buttons">
            <button className="secondary" onClick={() => setRemove(false)}>
              Keep board
            </button>
            <button className="primary danger-fill" disabled={busy} onClick={del}>
              Delete board
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
function App() {
  const route = useRoute(),
    [page, id] = route.split("/");
  const [items, setItems] = useState(null),
    [user, setUser] = useState({ isMember: false }),
    [config, setConfig] = useState(null),
    [error, setError] = useState(""),
    [modal, setModal] = useState(null);
  async function refresh() {
    const result = await api("boards");
    setItems(result.items);
  }
  async function load() {
    setError("");
    try {
      const session = await api("session");
      setUser(session.user);
      setConfig(session.firebase);
      await refresh();
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function openedAccount(u) {
    setUser(u);
    await refresh();
  }
  let content;
  if (error)
    content = (
      <div className="empty" role="alert">
        <p>{error}</p>
        <button className="secondary" onClick={load}>
          Try again
        </button>
      </div>
    );
  else if (!items)
    content = (
      <p role="status" className="empty">
        Opening the puzzle shelf…
      </p>
    );
  else if (page === "shelf" || page === "mine")
    content = (
      <Shelf
        key={page}
        mine={page === "mine"}
        items={items}
        user={user}
        signIn={() => setModal("account")}
      />
    );
  else if (page === "play" && /^\d+$/.test(id))
    content = <Play key={id} id={id} user={user} signIn={() => setModal("account")} />;
  else if (page === "create" || (page === "edit" && /^\d+$/.test(id)))
    content = (
      <Editor
        key={route}
        id={id}
        items={items}
        user={user}
        refresh={refresh}
        signIn={() => setModal("account")}
      />
    );
  else
    content = (
      <div className="empty">
        <h1>Page not found</h1>
        <a href="#shelf">Return to the puzzle shelf</a>
      </div>
    );
  return (
    <>
      <header>
        <div className="wrap mast">
          <Brand />
          <nav aria-label="Main navigation">
            <a href="#shelf" aria-current={page === "shelf" ? "page" : undefined}>
              Puzzle shelf
            </a>
            <a href="#mine" aria-current={page === "mine" ? "page" : undefined}>
              My boards
            </a>
            <button onClick={() => setModal("rules")}>How to play</button>
          </nav>
          <div className="mast-actions">
            <button className="account" onClick={() => setModal("account")}>
              <Icon name="user" size={16} />
              <span>{user.name || "Sign in"}</span>
            </button>
            <a className="primary small" href="#create">
              <Icon name="plus" size={16} /> Create board
            </a>
          </div>
        </div>
      </header>
      <main className="wrap" id="main" tabIndex="-1">
        {content}
      </main>
      <footer className="wrap">
        <span>Letterpress Puzzle Club</span>
        <button className="textbtn" onClick={() => setModal("rules")}>
          <Icon name="book" size={15} /> Game rules
        </button>
      </footer>
      {modal === "rules" && <Rules close={() => setModal(null)} />}
      {modal === "account" && (
        <Account user={user} config={config} done={openedAccount} close={() => setModal(null)} />
      )}
    </>
  );
}
ReactDOM.createRoot(document.getElementById("root")).render(
  window.practiceMode ? <PracticeApp /> : <App />
);
