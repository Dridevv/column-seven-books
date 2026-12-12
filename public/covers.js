// Cover art, drawn as SVG and keyed by the book's ID in the COBOL catalog.
// A new book without an entry here gets a plain cover with its title.

const repeat = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");

const COVERS = {
  B001: { bg: "#12355b", fg: "#f2f5f7", lines: ["MOBY-", "DICK"], art: `
    <path d="M0 225q25-22 50 0t50 0 50 0 50 0v75H0z" fill="#2f7fb5"/>
    <path d="M100 232c-4-34-9-48-50-62 26-5 43 3 50 19 7-16 24-24 50-19-41 14-46 28-50 62z" fill="#f2f5f7"/>
    <path d="M0 252q25-22 50 0t50 0 50 0 50 0v48H0z" fill="#1b5c8c"/>` },
  B002: { bg: "#c9e265", fg: "#1d2a12", lines: ["FRANKEN-", "STEIN"], art: `
    <path d="M118 118 62 212h34l-14 70 58-98h-36z" fill="#1d2a12"/>
    ${repeat(5, (i) => `<path d="M${22 + i * 39} 292v-14" stroke="#1d2a12" stroke-width="4"/>`)}` },
  B003: { bg: "#f4b8c5", fg: "#5b1230", lines: ["PRIDE AND", "PREJUDICE"], art: `
    <circle cx="76" cy="205" r="54" fill="#d6385e"/>
    <circle cx="124" cy="205" r="54" fill="#5b1230"/>
    <path d="M100 156.6a54 54 0 0 1 0 96.8 54 54 0 0 1 0-96.8z" fill="#ffe3e9"/>` },
  B004: { bg: "#17141c", fg: "#f3e9e9", lines: ["DRACULA"], art: `
    <circle cx="100" cy="178" r="70" fill="#d3202f"/>
    <path d="M0 300v-56l26-30 22 34 24-62 28 46 28-46 24 62 22-34 26 30v56z" fill="#17141c"/>` },
  B005: { bg: "#f08a24", fg: "#2b1503", lines: ["THE TIME", "MACHINE"], art: `
    ${repeat(5, (i) => `<circle cx="100" cy="200" r="${78 - i * 15}" fill="${i % 2 ? "#f08a24" : "#2b1503"}"/>`)}
    <path d="M100 200V140M100 200l36 20" stroke="#ffe2b8" stroke-width="6" stroke-linecap="round"/>` },
  B006: { bg: "#8ad0ee", fg: "#0c2c47", lines: ["ALICE'S", "ADVENTURES", "IN WONDER-", "LAND"], art: `
    ${repeat(32, (i) => { const x = i % 8, y = Math.floor(i / 8);
      return `<rect x="${x * 25}" y="${200 + y * 25}" width="25" height="25" fill="${(x + y) % 2 ? "#0c2c47" : "#f7fbfd"}"/>`; })}
    <path d="M148 196c-16-14-26-22-26-33a13 13 0 0 1 26-3 13 13 0 0 1 26 3c0 11-10 19-26 33z" fill="#e0314b"/>` },
  B007: { bg: "#4d5d3a", fg: "#f1eed9", lines: ["THE HOUND", "OF THE", "BASKER-", "VILLES"], art: `
    <circle cx="100" cy="226" r="60" fill="#f1eed9"/>
    <g fill="#1c2414"><path d="M100 222c16 0 30 18 30 30 0 14-16 12-30 10-14 2-30 4-30-10 0-12 14-30 30-30z"/>
    <ellipse cx="66" cy="219" rx="9" ry="13"/><ellipse cx="88" cy="199" rx="9" ry="14"/>
    <ellipse cx="112" cy="199" rx="9" ry="14"/><ellipse cx="134" cy="219" rx="9" ry="13"/></g>` },
  B008: { bg: "#0f5f55", fg: "#f7e7b4", lines: ["THE GREAT", "GATSBY"], art: `
    ${repeat(9, (i) => `<path d="M100 300 ${-40 + i * 35} 130" stroke="#e8c45a" stroke-width="3"/>`)}
    <path d="M40 300a60 60 0 0 1 120 0z" fill="#e8c45a"/><path d="M62 300a38 38 0 0 1 76 0z" fill="#0f5f55"/>
    <circle cx="100" cy="286" r="9" fill="#a6f2b4"/>` },
  B009: { bg: "#a92a1f", fg: "#ffe9d6", lines: ["THE WAR", "OF THE", "WORLDS"], art: `
    ${[[132, 168, 1], [56, 206, .7]].map(([x, y, s]) => `<g transform="translate(${x} ${y}) scale(${s})">
      <path d="M0 0-34 134M0 0 34 134M0 0 4 134" stroke="#2a0805" stroke-width="5"/>
      <ellipse rx="36" ry="17" fill="#2a0805"/><circle cy="2" r="7" fill="#ffd84d"/></g>`).join("")}` },
  B010: { bg: "#efe9fb", fg: "#3b2470", lines: ["LITTLE", "WOMEN"], art: `
    ${["#7a52c7", "#e2608f", "#f2a33a", "#3f9c8f"].map((c, i) =>
      `<path d="M${18 + i * 43} 300V${196 + [0, 14, 26, 6][i]}a17.5 17.5 0 0 1 35 0V300z" fill="${c}"/>
       <circle cx="${35.5 + i * 43}" cy="${160 + [0, 14, 26, 6][i]}" r="13" fill="${c}"/>`).join("")}` },
  B011: { bg: "#f2cf7a", fg: "#4a2606", lines: ["TREASURE", "ISLAND"], art: `
    <path d="M28 276c10-60 60-20 62-62s34-40 46-28" fill="none" stroke="#4a2606" stroke-width="5" stroke-dasharray="11 9"/>
    <path d="M140 150l34 34M174 150l-34 34" stroke="#c22f1c" stroke-width="12"/>` },
  B012: { bg: "#1f9d55", fg: "#f4ffe9", lines: ["THE", "WONDERFUL", "WIZARD", "OF OZ"], art: `
    <path d="M86 300 98 204h12l34 96z" fill="#ffd84d"/>
    ${[[70, 40], [88, 62], [106, 48], [124, 30]].map(([x, h]) =>
      `<path d="M${x} 206v-${h - 14}l8-14 8 14v${h - 14}z" fill="#c8f5a6"/>`).join("")}
    <path d="M0 300v-64q60-34 98-32l-12 96zM200 300v-64q-50-32-90-32l34 96z" fill="#137340"/>` },
};

const escape = (text) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function coverFor({ id, title }) {
  const { bg, fg, lines, art } = COVERS[id] ?? {
    bg: "#0b3d2b", fg: "#ffd84d", art: "", lines: title.toUpperCase().split(" ").slice(0, 6),
  };
  return `<svg class="cover" viewBox="0 0 200 300" aria-hidden="true">
    <rect width="200" height="300" fill="${bg}"/>${art}
    <g fill="${fg}" class="cover-title">${lines
      .map((line, i) => `<text x="16" y="${42 + i * 29}">${escape(line)}</text>`).join("")}</g>
    <path d="M7 0v300" stroke="#000" stroke-opacity=".16" stroke-width="2"/></svg>`;
}
