const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const ts = require(process.env.TYPESCRIPT_PATH || "typescript");

function compile(file) {
  const result = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.React, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true,
  });
  if (result.diagnostics.length) {
    for (const diagnostic of result.diagnostics)
      console.error(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
    process.exit(1);
  }
  return result.outputText;
}
const app = compile("frontend/app.jsx");
fs.writeFileSync("web/app.js", app);
const boards = execFileSync(process.env.PYTHON || "python3", ["-m", "letterpress.catalog"], {
  encoding: "utf8",
}).trim();
const scripts = [
  fs.readFileSync("web/vendor/react.min.js", "utf8"),
  fs.readFileSync("web/vendor/react-dom.min.js", "utf8"),
  fs.readFileSync("web/solver.js", "utf8"),
  "window.practiceMode=true; const practiceBoards=" + boards + ";",
  compile("frontend/practice.jsx"),
  app,
];
const css = fs
  .readFileSync("web/style.css", "utf8")
  .replace(
    /url\(vendor\/(\w+\.ttf)\)/g,
    (_, name) =>
      "url(data:font/ttf;base64," + fs.readFileSync("web/vendor/" + name).toString("base64") + ")"
  );
const html = fs
  .readFileSync("web/index.html", "utf8")
  .replace('<link rel="stylesheet" href="/assets/style.css">', () => "<style>" + css + "</style>")
  .replace(
    /<script defer src=[\s\S]+?<\/body>/,
    () =>
      scripts
        .map((code) => "<script>" + code.replace(/<\/script/gi, "<\\/script") + "</script>")
        .join("\n") + "</body>"
  );
fs.writeFileSync("Letterpress_Practice.html", html);
