import { mountSite, SITES } from "../site";

mountSite("");

const tiles = document.getElementById("tiles");
if (!tiles) throw new Error("#tiles missing");

for (const s of SITES) {
  const a = document.createElement("a");
  a.className = "card tile";
  a.href = s.href;

  const h = document.createElement("h2");
  h.textContent = `Meridian ${s.name}`;
  const p = document.createElement("p");
  p.textContent = s.tagline;

  const dl = document.createElement("dl");
  for (const [k, v] of [
    ["Proves", s.proves],
    ["Issued by", s.issuer],
  ] as const) {
    const dt = document.createElement("dt");
    dt.textContent = k;
    const dd = document.createElement("dd");
    dd.textContent = v;
    dl.append(dt, dd);
  }

  const go = document.createElement("span");
  go.className = "go";
  go.textContent = "Open scenario →";

  a.append(h, p, dl, go);
  tiles.append(a);
}
