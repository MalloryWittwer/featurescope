// Pack the web app (in build/) into the single HTML file that the Python package fills with data.
// Run it with `npm run build:viewer`.
const fs = require("fs");
const path = require("path");

const BUILD = path.join(__dirname, "../build");
const OUTPUT = path.join(__dirname, "../../python/src/featurescope/viewer.html");

const manifest = JSON.parse(fs.readFileSync(path.join(BUILD, "asset-manifest.json"), "utf8"));
const read = (entry) => fs.readFileSync(path.join(BUILD, entry), "utf8");

const readEntry = (extension) => {
  const entries = manifest.entrypoints.filter((entry) => entry.endsWith(extension));
  if (entries.length !== 1) throw new Error(`Expected one ${extension} file, got ${entries}`);
  return { name: entries[0], text: read(entries[0]).replace(/\n?(\/\/|\/\*)# sourceMappingURL=.*/, "") };
};

const css = readEntry(".css").text;
const js = readEntry(".js");
const licenses = read(`${js.name}.LICENSE.txt`);

if (/url\((?!["']?data:)/.test(css)) {
  throw new Error("The CSS loads other files, so the viewer would not work offline.");
}

const html = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Featurescope</title>
    <style>${css}</style>
  </head>
  <body>
    <noscript>You need to enable JavaScript to run this app.</noscript>
    <div id="root"></div>
    <script type="application/json" id="featurescope-data">__FEATURESCOPE_DATA__</script>
    <script>
${licenses}
${js.text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--")}
    </script>
  </body>
</html>
`;

if (html.split("__FEATURESCOPE_DATA__").length !== 2) {
  throw new Error("The placeholder for the data must occur exactly once.");
}

fs.writeFileSync(OUTPUT, html);
console.log(`Saved: ${path.relative(process.cwd(), OUTPUT)} (${Math.round(html.length / 1024)} KB)`);
