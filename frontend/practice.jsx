// Standalone practice edition. Progress stays in this browser.
const practiceStore = (() => {
  const cache = {};
  function read(id) {
    if (cache[id]) return cache[id];
    let saved;
    try {
      saved = JSON.parse(localStorage.getItem("letterpress.practice.v1." + id));
    } catch {}
    const board = practiceBoards.find((item) => item.id === id);
    const valid =
      saved && saved.board?.edition === board.edition && saved.clues?.length === board.count;
    cache[id] = valid
      ? saved
      : {
          board,
          score: 0,
          finished: false,
          clues: board.key.map((c) => ({
            text: c.text,
            letters: c.answer.length,
            status: "open",
            hint: null,
            answer: null,
          })),
        };
    return cache[id];
  }
  function save(id, state) {
    try {
      localStorage.setItem("letterpress.practice.v1." + id, JSON.stringify(state));
    } catch {}
  }
  return async function (path, method, body) {
    if (path === "boards") return { items: practiceBoards };
    const id = Number(path.split("/")[1]),
      board = practiceBoards.find((x) => x.id === id);
    if (!board) throw new Error("This practice board is unavailable.");
    const game = read(id);
    const { action, index, word } = body;
    let feedback = "";
    if (action !== "start") {
      const clue = game.clues[index],
        answer = board.key[index].answer;
      if (clue.status === "open") {
        if (action === "hint") {
          clue.hint = answer[0];
          feedback = "The answer begins with " + clue.hint + ".";
        }
        if (action === "reveal") {
          clue.status = "revealed";
          clue.answer = answer;
          feedback = "The answer was " + answer + ".";
        }
        if (action === "guess") {
          if (word.trim().toUpperCase() !== answer)
            return {
              ...game,
              correct: false,
              feedback: "That word doesn’t fit this clue. Try again.",
            };
          clue.answer = answer;
          clue.status = "solved";
          const points = clue.hint ? 60 : 100;
          game.score += points;
          feedback = answer + " is right. +" + points + " points.";
        }
      }
      game.finished = game.clues.every((c) => c.status !== "open");
      save(id, game);
    }
    return JSON.parse(JSON.stringify({ ...game, feedback }));
  };
})();
function PracticeApp() {
  const [route, id] = useRoute().split("/");
  const [rules, setRules] = useState(false);
  return (
    <>
      <header>
        <div className="wrap mast">
          <Brand />
          <nav aria-label="Practice navigation">
            <a href="#shelf">Practice shelf</a>
            <button onClick={() => setRules(true)}>How to play</button>
          </nav>
        </div>
      </header>
      <main id="main" className="wrap" tabIndex="-1">
        {route === "play" ? (
          <Play key={id} id={id} user={{ isMember: false }} />
        ) : (
          <Shelf items={practiceBoards} mine={false} user={{ isMember: false }} />
        )}
      </main>
      <footer className="wrap">
        <span>Letterpress · Offline practice</span>
        <button className="textbtn" onClick={() => setRules(true)}>
          Game rules
        </button>
      </footer>
      {rules && <Rules close={() => setRules(false)} />}
    </>
  );
}
