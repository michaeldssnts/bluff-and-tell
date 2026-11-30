import { MIN_PLAYERS, MAX_PLAYERS } from "/game-options.js";

const icons = {
  sparkles:
    '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM21 2v4m-2-2h4"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.01"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12"/><circle cx="12" cy="12" r="3"/>',
  shuffle:
    '<path d="m3 5 4 0 10 14h4m-4-4 4 4-4 3M3 19h4l10-14h4m-4-3 4 3-4 4"/>',
  trophy:
    '<path d="M8 3h8v7a4 4 0 0 1-8 0zm0 2H4v3a4 4 0 0 0 4 4m8-7h4v3a4 4 0 0 1-4 4m-4 2v6m-5 1h10"/>',
  camera:
    '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
  pencil: '<path d="m4 20 4-1 11-11-3-3L5 16zM14 6l3 3"/>',
};
const icon = (name, size = 18) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name] ?? ""}</svg>`;

export function siteHeader({
  status = '<span class="pill">A party in your pocket</span>',
  actions = "",
  gameHome = false,
  active = location.pathname,
} = {}) {
  return `<header class="site-header"><a class="wordmark" href="/" ${gameHome ? "data-game-home" : ""}><span class="mark" aria-hidden="true"><b>BT</b></span>BLUFF <b>&amp;</b> TELL</a><div class="header-right">${status}${actions}<nav class="header-nav" aria-label="Main menu"><a class="text-button" href="/" ${gameHome ? "data-game-home" : ""} ${active === "/" ? 'aria-current="page"' : ""}>Play</a><button class="text-button" type="button" data-help>${icon("help")}<span>How to play</span></button><a class="text-button" href="/packs" ${active.replace(/\/$/, "") === "/packs" ? 'aria-current="page"' : ""}>Expansion packs</a></nav></div></header>`;
}

export function scoringGuide(mode = "mixed") {
  const truth = [
    ["eye", "+2", "Spot the truth", "Pick the real answer."],
    ["shuffle", "+1", "Sell your lie", "For each friend you fool."],
    ["sparkles", "+1", "Stump the room", "Bonus if nobody spots your truth."],
  ];
  const creative = [
    ["camera", "+2", "Photo vote", "For each vote your photo gets.", "faces"],
    [
      "pencil",
      "+2",
      "Doodle vote",
      "For each vote your doodle gets.",
      "doodles",
    ],
    ["mic", "+2", "Jingle vote", "For each vote your advert gets.", "audio"],
  ];
  const cards = [
    ...(["classic", "mixed"].includes(mode) ? truth : []),
    ...creative.filter((c) => mode === "mixed" || c[4] === mode),
  ];
  return `<div class="score-guide"><p class="score-goal">${icon("trophy", 20)} <strong>Most points wins.</strong></p><ul class="score-cards">${cards.map(([symbol, points, title, hint]) => `<li class="score-rule"><span class="score-rule-icon">${icon(symbol, 22)}</span><strong class="score-rule-points">${points}<small>pts</small></strong><div><strong>${title}</strong><p>${hint}</p></div></li>`).join("")}</ul><p class="score-footnote">No self-voting. Nice try.</p></div>`;
}

for (const mount of document.querySelectorAll("[data-site-header]")) {
  mount.outerHTML = siteHeader();
}
const helpTemplate = document.createElement("template");
helpTemplate.innerHTML = `<dialog id="help-dialog" aria-labelledby="help-title">
      <button
        class="icon-button close-dialog"
        data-close-help
        aria-label="Close instructions"
      >
        ×
      </button>
      <span class="eyebrow">THE GROUP CHAT, IN GAME FORM</span>
      <h2 id="help-title">Four ways to play.<br />One big laugh.</h2>
      <ol class="rules-list">
        <li>
          <strong>Gather the suspects.</strong> ${MIN_PLAYERS}–${MAX_PLAYERS} people. One phone each.
        </li>
        <li>
          <strong>Pick your chaos.</strong> 5, 10, 20 or 30 questions. Truths,
          photos, doodles and silly audio challenges.
        </li>
        <li>
          <strong>Play. Vote. Reveal.</strong> One question at a time. Tap Next
          together.
        </li>
      </ol>
      <section aria-label="How do I win?" id="help-scoring"></section>
      <button class="button primary full" data-close-help>
        Let’s get ridiculous.
      </button>
    </dialog>`;
document.body.append(helpTemplate.content);
document.querySelector("#help-scoring").innerHTML = scoringGuide();
document.addEventListener("click", (event) => {
  const control = event.target.closest?.("[data-help], [data-close-help]");
  if (!control) return;
  if (control.matches("[data-help]"))
    document.querySelector("#help-dialog").showModal();
  else control.closest("dialog").close();
});
