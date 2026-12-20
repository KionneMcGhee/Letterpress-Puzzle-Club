"use strict";
const { useState, useEffect, useRef } = React;
let csrf = "";
async function api(path, method = "GET", data) {
    if (window.practiceMode)
        return practiceStore(path, method, data);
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
    }
    catch {
        throw new Error("The puzzle server is unavailable. Reopen the launcher and refresh.");
    }
    if (!res.ok)
        throw new Error(result.error || "The request could not be completed.");
    if (result.csrf)
        csrf = result.csrf;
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
    arrow: (React.createElement(React.Fragment, null,
        React.createElement("path", { d: "M4 12h15m-6-6 6 6-6 6" }))),
    back: (React.createElement(React.Fragment, null,
        React.createElement("path", { d: "M20 12H5m6-6-6 6 6 6" }))),
    grid: (React.createElement(React.Fragment, null,
        React.createElement("rect", { x: "3", y: "3", width: "7", height: "7", rx: "1" }),
        React.createElement("rect", { x: "14", y: "3", width: "7", height: "7", rx: "1" }),
        React.createElement("rect", { x: "3", y: "14", width: "7", height: "7", rx: "1" }),
        React.createElement("rect", { x: "14", y: "14", width: "7", height: "7", rx: "1" }))),
    plus: React.createElement("path", { d: "M12 5v14M5 12h14" }),
    close: React.createElement("path", { d: "m6 6 12 12M18 6 6 18" }),
    bulb: (React.createElement(React.Fragment, null,
        React.createElement("path", { d: "M8 15c0-2-3-3-3-7a7 7 0 0 1 14 0c0 4-3 5-3 7l-1 2H9zM9 21h6" }))),
    book: (React.createElement(React.Fragment, null,
        React.createElement("path", { d: "M4 5h7l1 2 1-2h7v14h-7l-1 1-1-1H4zM12 7v11" }))),
    user: (React.createElement(React.Fragment, null,
        React.createElement("circle", { cx: "12", cy: "7", r: "3.5" }),
        React.createElement("path", { d: "M5 21v-2a7 7 0 0 1 14 0v2" }))),
    search: (React.createElement(React.Fragment, null,
        React.createElement("circle", { cx: "10", cy: "10", r: "6" }),
        React.createElement("path", { d: "m15 15 6 6" }))),
    check: React.createElement("path", { d: "m4 12 5 5L20 6" }),
    medal: (React.createElement(React.Fragment, null,
        React.createElement("circle", { cx: "12", cy: "9", r: "6" }),
        React.createElement("path", { d: "m8 14-2 7 6-3 6 3-2-7" }))),
};
function Icon({ name, size = 18 }) {
    return (React.createElement("svg", { "aria-hidden": "true", width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "1.7", strokeLinecap: "round", strokeLinejoin: "round" }, glyph[name]));
}
function Brand() {
    return (React.createElement("a", { href: "#shelf", className: "brand", "aria-label": "Letterpress home" },
        React.createElement("span", { className: "mark", "aria-hidden": "true" },
            React.createElement("i", null),
            React.createElement("i", null),
            React.createElement("i", null),
            React.createElement("i", null)),
        "Letterpress",
        React.createElement("span", { className: "brand-period" }, ".")));
}
function Modal({ title, close, children }) {
    const ref = useRef(null);
    useEffect(() => {
        const node = ref.current;
        node.showModal();
        return () => node.close();
    }, []);
    return (React.createElement("dialog", { ref: ref, onCancel: close, onClick: (e) => {
            if (e.target === e.currentTarget)
                close();
        } },
        React.createElement("section", null,
            React.createElement("div", { className: "row" },
                React.createElement("h2", null, title),
                React.createElement("button", { "aria-label": "Close dialog", className: "icon", onClick: close },
                    React.createElement(Icon, { name: "close" }))),
            children)));
}
function Rules({ close }) {
    return (React.createElement(Modal, { title: "How to play", close: close },
        React.createElement("ol", { className: "rules" },
            React.createElement("li", null,
                React.createElement("b", null, "Read the clue."),
                " Find its answer hidden on the four-by-four board."),
            React.createElement("li", null,
                React.createElement("b", null, "Trace or type."),
                " Move horizontally, vertically, or diagonally. Each tile can appear once per word. Tap the last tile again to undo it."),
            React.createElement("li", null,
                React.createElement("b", null, "Check your word."),
                " A correct answer earns 100 points. Guess as often as you like."),
            React.createElement("li", null,
                React.createElement("b", null, "Ask for a hint."),
                " See the first letter and earn up to 60 points. Revealing the answer closes that clue for zero points.")),
        React.createElement("p", { className: "muted" },
            "Finish every clue to see your score.",
            " ",
            window.practiceMode
                ? "Practice scores stay in this browser."
                : "Signed-in players can rank on boards made by other authors."),
        React.createElement("button", { className: "primary", onClick: close }, "Got it")));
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
    const [mode, setMode] = useState("login"), [error, setError] = useState(""), [busy, setBusy] = useState(false), [sdk, setSdk] = useState(null);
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
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
        }
    }
    async function google() {
        setBusy(true);
        setError("");
        try {
            const result = await sdk.auth.signInWithPopup(sdk.instance, new sdk.auth.GoogleAuthProvider());
            const token = await result.user.getIdToken();
            await sdk.auth.signOut(sdk.instance);
            await submit("google", { token });
        }
        catch (e) {
            setError("Google sign-in did not finish. You can try again.");
            setBusy(false);
        }
    }
    return (React.createElement(Modal, { title: user.isMember ? "Player account" : mode === "login" ? "Welcome back" : "Join the club", close: close },
        error && (React.createElement("p", { role: "alert", className: "error" }, error)),
        user.isMember ? (React.createElement(React.Fragment, null,
            React.createElement("p", null,
                "Signed in as ",
                React.createElement("b", null, user.name),
                "."),
            React.createElement("button", { className: "secondary", disabled: busy, onClick: () => submit("logout", {}) }, "Sign out"))) : (React.createElement(React.Fragment, null,
            React.createElement("p", { className: "muted" }, "Save your scores and publish boards for other players."),
            React.createElement("form", { onSubmit: (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    submit(mode, { name: f.get("name"), password: f.get("password") });
                } },
                React.createElement("label", null,
                    "Player name",
                    React.createElement("input", { name: "name", required: true, maxLength: "22", autoComplete: "username", placeholder: "Your player name" })),
                React.createElement("label", null,
                    "Password",
                    React.createElement("input", { name: "password", type: "password", required: true, minLength: mode === "register" ? 8 : 1, maxLength: "200", autoComplete: mode === "login" ? "current-password" : "new-password", placeholder: mode === "register" ? "At least 8 characters" : "Your password" })),
                React.createElement("button", { disabled: busy, className: "primary full" }, mode === "login" ? "Sign in" : "Create account")),
            config && (React.createElement("button", { className: "secondary full", disabled: !sdk || busy, onClick: google }, "Continue with Google")),
            React.createElement("button", { className: "textbtn auth-switch", onClick: () => {
                    setError("");
                    setMode(mode === "login" ? "register" : "login");
                } }, mode === "login" ? "New here? Create an account" : "Already a player? Sign in")))));
}
function BoardArt({ board, large = false }) {
    return (React.createElement("div", { "aria-hidden": "true", className: "art theme-" + board.color + (large ? " art-large" : "") },
        React.createElement("div", { className: "contour" }),
        React.createElement("div", { className: "paper-grid" }, board.grid.flat().map((c, i) => (React.createElement("span", { key: i }, c)))),
        React.createElement("span", { className: "print-code" },
            "LP / ",
            String(board.id).padStart(3, "0"))));
}
function TileCard({ board, mine }) {
    return (React.createElement("article", { className: "card" },
        React.createElement("a", { className: "cover", href: "#play/" + board.id, "aria-label": "Play " + board.title },
            React.createElement(BoardArt, { board: board })),
        React.createElement("div", { className: "cardbody" },
            React.createElement("div", { className: "eyebrow" },
                board.count,
                " CLUES ",
                React.createElement("span", null, " / "),
                " 4 \u00D7 4"),
            React.createElement("h3", null,
                React.createElement("a", { href: "#play/" + board.id }, board.title)),
            React.createElement("div", { className: "row card-foot" },
                React.createElement("span", null, board.author),
                mine ? (React.createElement("a", { className: "textbtn", href: "#edit/" + board.id }, "Edit board")) : (React.createElement("a", { className: "circle", href: "#play/" + board.id, "aria-label": "Open " + board.title },
                    React.createElement(Icon, { name: "arrow", size: 16 })))))));
}
function Shelf({ items, mine, user, signIn }) {
    const [search, setSearch] = useState("");
    const featured = !mine && !search ? items.find((b) => b.author === "Puzzle desk") : null;
    const filtered = items.filter((b) => (!mine || b.mine) &&
        b.id !== featured?.id &&
        [b.title, b.author, b.description].join(" ").toLowerCase().includes(search.toLowerCase()));
    return (React.createElement(React.Fragment, null,
        featured && (React.createElement("section", { className: "feature" },
            React.createElement("div", { className: "feature-copy" },
                React.createElement("div", { className: "eyebrow green" },
                    React.createElement("span", { className: "dot" }),
                    " PUZZLE DESK PICK"),
                React.createElement("h1", null, featured.title),
                React.createElement("p", null, featured.description),
                React.createElement("div", { className: "feature-actions" },
                    React.createElement("a", { className: "primary", href: "#play/" + featured.id },
                        "Play board ",
                        React.createElement(Icon, { name: "arrow" })),
                    React.createElement("span", { className: "meta" },
                        featured.count,
                        " clues ",
                        React.createElement("span", null, "\u00B7"),
                        " 4 \u00D7 4 grid"))),
            React.createElement(BoardArt, { board: featured, large: true }))),
        React.createElement("section", { className: "shelf-section" },
            React.createElement("div", { className: "section-head" },
                React.createElement("div", null,
                    mine ? React.createElement("h1", null, "My boards") : React.createElement("h2", null, search ? "Search results" : "The puzzle shelf"),
                    React.createElement("p", { className: "muted" }, mine
                        ? "Boards you’ve published in the club."
                        : search
                            ? "Boards matching your search."
                            : "Choose a board and follow the clues.")),
                React.createElement("label", { className: "search" },
                    React.createElement(Icon, { name: "search", size: 16 }),
                    React.createElement("input", { "aria-label": "Search boards", value: search, onChange: (e) => setSearch(e.target.value), placeholder: "Search boards" }))),
            React.createElement("div", { className: "cards" }, filtered.map((b) => (React.createElement(TileCard, { key: b.id, board: b, mine: mine })))),
            !filtered.length && (React.createElement("div", { className: "empty" },
                React.createElement(Icon, { name: "grid", size: 30 }),
                React.createElement("h3", null, search
                    ? "No matching boards"
                    : mine
                        ? "Your first board starts here"
                        : "The shelf is empty"),
                search ? (React.createElement("button", { className: "secondary", onClick: () => setSearch("") }, "Clear search")) : (React.createElement("button", { className: "primary", onClick: () => (user.isMember ? go("create") : signIn()) }, user.isMember ? "Create a board" : "Sign in to create a board")))))));
}
function Leaderboard({ id }) {
    const [rows, setRows] = useState(null), [error, setError] = useState("");
    useEffect(() => {
        api("boards/" + id + "/ranking")
            .then((x) => setRows(x.items))
            .catch((e) => setError(e.message));
    }, [id]);
    return (React.createElement("div", { className: "leader" },
        React.createElement("div", { className: "eyebrow green" },
            React.createElement(Icon, { name: "medal", size: 16 }),
            " BOARD LEADERBOARD"),
        error ? (React.createElement("p", { role: "alert" }, error)) : rows === null ? (React.createElement("p", null, "Loading scores\u2026")) : rows.length ? (React.createElement("ol", null, rows.map((r, i) => (React.createElement("li", { key: i },
            React.createElement("span", null,
                i + 1,
                ". ",
                r.name),
            React.createElement("b", null,
                r.score,
                " pts")))))) : (React.createElement("p", { className: "muted" }, "The first ranked finish is still up for grabs."))));
}
function Play({ id, user, signIn }) {
    const [game, setGame] = useState(null), [index, select] = useState(0), [word, setWord] = useState(""), [path, setPath] = useState([]), [msg, setMsg] = useState(""), [error, setError] = useState(""), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false);
    useEffect(() => {
        let active = true;
        api("boards/" + id + "/play", "POST", { action: "start" })
            .then((g) => {
            if (active) {
                setGame(g);
                select(Math.max(0, g.clues.findIndex((c) => c.status === "open")));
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
            if (action !== "hint" && g.correct !== false)
                clear();
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
            setConfirm(false);
        }
    }
    function tile(i) {
        let p = path.slice();
        const last = p.at(-1);
        if (last === i)
            p.pop();
        else {
            if (p.includes(i)) {
                setMsg("Each tile can be used once per word.");
                return;
            }
            if (last !== undefined &&
                (Math.abs(Math.floor(last / 4) - Math.floor(i / 4)) > 1 ||
                    Math.abs((last % 4) - (i % 4)) > 1)) {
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
        return (React.createElement("div", { className: "empty", role: "status" },
            error || "Opening board…",
            " ",
            React.createElement("a", { href: "#shelf" }, "Back to shelf")));
    const board = game.board, clue = game.clues[index], done = clue.status !== "open", count = game.clues.filter((c) => c.status !== "open").length;
    const shown = done
        ? (LetterpressTiles.findWord(board.grid, clue.answer) || []).map(([r, c]) => 4 * r + c)
        : path;
    return (React.createElement(React.Fragment, null,
        React.createElement("a", { className: "back", href: "#shelf" },
            React.createElement(Icon, { name: "back", size: 15 }),
            " Puzzle shelf"),
        React.createElement("div", { className: "game-head" },
            React.createElement("div", null,
                React.createElement("div", { className: "eyebrow green" },
                    "BOARD ",
                    String(id).padStart(3, "0"),
                    " / ",
                    board.author),
                React.createElement("h1", null, board.title)),
            React.createElement("div", { className: "score" },
                React.createElement("strong", null, game.score),
                React.createElement("span", null, "POINTS"))),
        React.createElement("div", { className: "play-layout" },
            React.createElement("div", null,
                React.createElement("div", { className: "playing-board theme-" + board.color },
                    React.createElement("div", { className: "live-grid" }, board.grid.flat().map((c, i) => (React.createElement("button", { key: i, className: shown.includes(i) ? "selected" : "", disabled: done || busy, onClick: () => tile(i), "aria-label": c + ", row " + (Math.floor(i / 4) + 1) + ", column " + ((i % 4) + 1), "aria-pressed": shown.includes(i) },
                        c,
                        shown.includes(i) && React.createElement("small", null, shown.indexOf(i) + 1)))))),
                React.createElement("p", { className: "under" }, "Tap adjacent letters in any direction, or type your answer.")),
            React.createElement("section", { className: "clue-panel" },
                React.createElement("div", { className: "row" },
                    React.createElement("span", { className: "eyebrow" }, "CLUE BOOK"),
                    React.createElement("span", { className: "meta" },
                        count,
                        " of ",
                        game.clues.length,
                        " closed")),
                React.createElement("div", { className: "clue-tabs", "aria-label": "Choose a clue" }, game.clues.map((c, i) => (React.createElement("button", { key: i, disabled: busy, "aria-current": index === i ? "step" : undefined, className: index === i ? "now" : "", "aria-label": "Clue " + (i + 1) + ", " + c.status, onClick: () => switchTo(i) }, c.status === "solved" ? (React.createElement(Icon, { name: "check", size: 14 })) : c.status === "revealed" ? ("◇") : (i + 1))))),
                React.createElement("div", { className: "eyebrow green" },
                    "CLUE ",
                    String(index + 1).padStart(2, "0"),
                    " / ",
                    clue.letters,
                    " LETTERS"),
                React.createElement("h2", null, clue.text),
                clue.hint && (React.createElement("p", { className: "hint" },
                    "First letter ",
                    React.createElement("b", null, clue.hint))),
                done ? (React.createElement("div", { className: "answered" },
                    React.createElement("div", { className: "eyebrow" }, clue.status === "solved" ? "SOLVED" : "REVEALED"),
                    React.createElement("strong", null, clue.answer))) : (React.createElement("form", { onSubmit: (e) => {
                        e.preventDefault();
                        act("guess");
                    } },
                    React.createElement("label", null,
                        "Your answer",
                        React.createElement("input", { autoComplete: "off", spellCheck: "false", maxLength: "32", value: word, onChange: (e) => {
                                setWord(e.target.value);
                                setPath([]);
                                setMsg("");
                            }, placeholder: "Enter a word" })),
                    React.createElement("button", { className: "primary full", disabled: busy || !word.trim() },
                        "Check word ",
                        React.createElement(Icon, { name: "arrow" })),
                    React.createElement("div", { className: "helpers" },
                        React.createElement("button", { type: "button", className: "textbtn", disabled: busy || !!clue.hint, onClick: () => act("hint") },
                            React.createElement(Icon, { name: "bulb", size: 15 }),
                            " ",
                            clue.hint ? "Hint used" : "Get hint"),
                        React.createElement("button", { type: "button", className: "textbtn", disabled: busy, onClick: () => setConfirm(true) }, "Reveal answer")))),
                React.createElement("p", { className: "feedback", role: "status" }, error || msg),
                done && !game.finished && (React.createElement("button", { className: "primary", onClick: () => switchTo(game.clues.findIndex((c) => c.status === "open")) },
                    "Next open clue ",
                    React.createElement(Icon, { name: "arrow" }))),
                game.finished && (React.createElement("div", { className: "finish" },
                    React.createElement("h3", null, "Board complete"),
                    React.createElement("p", null,
                        game.score,
                        " of ",
                        game.clues.length * 100,
                        " points \u00B7",
                        " ",
                        game.clues.filter((c) => c.status === "solved").length,
                        " solved"),
                    !window.practiceMode && !user.isMember && (React.createElement("button", { className: "textbtn", onClick: signIn }, "Create an account to keep this score")),
                    React.createElement("a", { href: "#shelf", className: "primary" },
                        "Find another board ",
                        React.createElement(Icon, { name: "arrow" })))))),
        game.finished && !window.practiceMode && React.createElement(Leaderboard, { key: user.name, id: id }),
        confirm && (React.createElement(Modal, { title: "Reveal this answer?", close: () => setConfirm(false) },
            React.createElement("p", null,
                "This closes clue ",
                index + 1,
                " for zero points. You can still solve the other clues."),
            React.createElement("div", { className: "buttons" },
                React.createElement("button", { className: "secondary", onClick: () => setConfirm(false) }, "Keep playing"),
                React.createElement("button", { className: "primary", disabled: busy, onClick: () => act("reveal") }, "Reveal answer"))))));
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
    const [ready, setReady] = useState(!id), [error, setError] = useState(""), [busy, setBusy] = useState(false), [remove, setRemove] = useState(false);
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
        return (React.createElement("section", { className: "empty" },
            React.createElement("h1", null, "Make a board"),
            React.createElement("p", null, "Sign in to publish a puzzle with your own board and clues."),
            React.createElement("button", { className: "primary", onClick: signIn }, "Sign in")));
    if (!ready)
        return React.createElement("p", { role: "status" }, error || "Opening your board…");
    function set(key, value) {
        setForm((f) => ({ ...f, [key]: value }));
        setError("");
    }
    function changeClue(index, key, value) {
        set("clues", form.clues.map((c, i) => (i === index ? { ...c, [key]: value } : c)));
    }
    async function save(e) {
        e.preventDefault();
        setError("");
        setBusy(true);
        try {
            await api(id ? "boards/" + id : "boards", id ? "PUT" : "POST", form);
            await refresh();
            go("mine");
        }
        catch (e) {
            setError(e.message);
        }
        finally {
            setBusy(false);
        }
    }
    async function del() {
        setBusy(true);
        try {
            await api("boards/" + id, "DELETE", { edition: form.edition });
            await refresh();
            go("mine");
        }
        catch (e) {
            setError(e.message);
            setRemove(false);
        }
        finally {
            setBusy(false);
        }
    }
    return (React.createElement(React.Fragment, null,
        React.createElement("a", { href: "#mine", className: "back" },
            React.createElement(Icon, { name: "back", size: 15 }),
            " My boards"),
        React.createElement("div", { className: "page-title" },
            React.createElement("div", { className: "eyebrow green" }, "PUZZLE WORKSHOP"),
            React.createElement("h1", null, id ? "Edit your board" : "Make a board"),
            React.createElement("p", { className: "muted" }, id
                ? "Saving publishes a new edition with a fresh leaderboard."
                : "Start with the sample letters and clues, or replace them with your own.")),
        React.createElement("form", { className: "editor", onSubmit: save },
            React.createElement("div", { className: "editor-sheet" },
                React.createElement("h2", null, "The board"),
                React.createElement("label", null,
                    "Title",
                    React.createElement("input", { required: true, maxLength: "64", value: form.title, onChange: (e) => set("title", e.target.value), placeholder: "Name your puzzle" })),
                React.createElement("label", null,
                    "Description ",
                    React.createElement("small", null, "(optional)"),
                    React.createElement("textarea", { rows: "2", maxLength: "180", value: form.description, onChange: (e) => set("description", e.target.value), placeholder: "Give players a sense of the theme." })),
                React.createElement("label", null,
                    "Cover color",
                    React.createElement("select", { value: form.color, onChange: (e) => set("color", e.target.value) }, Object.entries({
                        moss: "Greenhouse",
                        night: "Midnight",
                        clay: "Terracotta",
                        blue: "Harbor blue",
                    }).map(([v, n]) => (React.createElement("option", { value: v, key: v }, n))))),
                React.createElement("fieldset", null,
                    React.createElement("legend", null, "Letter tiles"),
                    React.createElement("p", { className: "muted" }, "Use one letter per tile, or Qu. Each answer needs a connected path."),
                    React.createElement("div", { className: "edit-grid theme-" + form.color }, form.grid.flat().map((val, i) => (React.createElement("input", { key: i, "aria-label": "Tile " + (i + 1), value: val, required: true, maxLength: "2", pattern: "[A-Za-z]|[Qq][Uu]", onFocus: (e) => e.target.select(), onChange: (e) => set("grid", form.grid.map((row, r) => row.map((c, col) => (r * 4 + col === i ? e.target.value.toUpperCase() : c)))) })))))),
            React.createElement("div", { className: "editor-sheet" },
                React.createElement("div", { className: "row" },
                    React.createElement("h2", null, "The clues"),
                    React.createElement("span", { className: "meta" },
                        form.clues.length,
                        " / 8")),
                form.clues.map((c, i) => (React.createElement("div", { className: "edit-clue", key: i },
                    React.createElement("div", { className: "row" },
                        React.createElement("span", { className: "eyebrow" },
                            "CLUE ",
                            String(i + 1).padStart(2, "0")),
                        form.clues.length > 2 && (React.createElement("button", { type: "button", className: "textbtn", onClick: () => set("clues", form.clues.filter((_, j) => j !== i)) }, "Remove"))),
                    React.createElement("label", null,
                        "Clue text",
                        React.createElement("input", { required: true, maxLength: "140", value: c.text, onChange: (e) => changeClue(i, "text", e.target.value) })),
                    React.createElement("label", null,
                        "Answer",
                        React.createElement("input", { required: true, minLength: "3", maxLength: "32", pattern: "[a-zA-Z]+", value: c.answer, onChange: (e) => changeClue(i, "answer", e.target.value.toUpperCase()) }))))),
                form.clues.length < 8 && (React.createElement("button", { className: "secondary", type: "button", onClick: () => set("clues", [...form.clues, { text: "", answer: "" }]) },
                    React.createElement(Icon, { name: "plus" }),
                    " Add clue"))),
            React.createElement("div", { className: "editor-actions" },
                error && (React.createElement("p", { role: "alert", className: "error" }, error)),
                React.createElement("div", { className: "row" },
                    React.createElement("div", { className: "buttons" },
                        React.createElement("button", { className: "primary", disabled: busy },
                            id ? "Save new edition" : "Publish board",
                            " ",
                            React.createElement(Icon, { name: "arrow" })),
                        React.createElement("a", { className: "textbtn", href: "#mine" }, "Cancel")),
                    id && (React.createElement("button", { type: "button", className: "textbtn danger", onClick: () => setRemove(true) }, "Delete board"))))),
        remove && (React.createElement(Modal, { title: "Delete this board?", close: () => setRemove(false) },
            React.createElement("p", null,
                "\u201C",
                form.title,
                "\u201D and its scores will be removed from the club."),
            React.createElement("div", { className: "buttons" },
                React.createElement("button", { className: "secondary", onClick: () => setRemove(false) }, "Keep board"),
                React.createElement("button", { className: "primary danger-fill", disabled: busy, onClick: del }, "Delete board"))))));
}
function App() {
    const route = useRoute(), [page, id] = route.split("/");
    const [items, setItems] = useState(null), [user, setUser] = useState({ isMember: false }), [config, setConfig] = useState(null), [error, setError] = useState(""), [modal, setModal] = useState(null);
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
        }
        catch (e) {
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
        content = (React.createElement("div", { className: "empty", role: "alert" },
            React.createElement("p", null, error),
            React.createElement("button", { className: "secondary", onClick: load }, "Try again")));
    else if (!items)
        content = (React.createElement("p", { role: "status", className: "empty" }, "Opening the puzzle shelf\u2026"));
    else if (page === "shelf" || page === "mine")
        content = (React.createElement(Shelf, { key: page, mine: page === "mine", items: items, user: user, signIn: () => setModal("account") }));
    else if (page === "play" && /^\d+$/.test(id))
        content = React.createElement(Play, { key: id, id: id, user: user, signIn: () => setModal("account") });
    else if (page === "create" || (page === "edit" && /^\d+$/.test(id)))
        content = (React.createElement(Editor, { key: route, id: id, items: items, user: user, refresh: refresh, signIn: () => setModal("account") }));
    else
        content = (React.createElement("div", { className: "empty" },
            React.createElement("h1", null, "Page not found"),
            React.createElement("a", { href: "#shelf" }, "Return to the puzzle shelf")));
    return (React.createElement(React.Fragment, null,
        React.createElement("header", null,
            React.createElement("div", { className: "wrap mast" },
                React.createElement(Brand, null),
                React.createElement("nav", { "aria-label": "Main navigation" },
                    React.createElement("a", { href: "#shelf", "aria-current": page === "shelf" ? "page" : undefined }, "Puzzle shelf"),
                    React.createElement("a", { href: "#mine", "aria-current": page === "mine" ? "page" : undefined }, "My boards"),
                    React.createElement("button", { onClick: () => setModal("rules") }, "How to play")),
                React.createElement("div", { className: "mast-actions" },
                    React.createElement("button", { className: "account", onClick: () => setModal("account") },
                        React.createElement(Icon, { name: "user", size: 16 }),
                        React.createElement("span", null, user.name || "Sign in")),
                    React.createElement("a", { className: "primary small", href: "#create" },
                        React.createElement(Icon, { name: "plus", size: 16 }),
                        " Create board")))),
        React.createElement("main", { className: "wrap", id: "main", tabIndex: "-1" }, content),
        React.createElement("footer", { className: "wrap" },
            React.createElement("span", null, "Letterpress Puzzle Club"),
            React.createElement("button", { className: "textbtn", onClick: () => setModal("rules") },
                React.createElement(Icon, { name: "book", size: 15 }),
                " Game rules")),
        modal === "rules" && React.createElement(Rules, { close: () => setModal(null) }),
        modal === "account" && (React.createElement(Account, { user: user, config: config, done: openedAccount, close: () => setModal(null) }))));
}
ReactDOM.createRoot(document.getElementById("root")).render(window.practiceMode ? React.createElement(PracticeApp, null) : React.createElement(App, null));
