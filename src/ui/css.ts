export const PANEL_CSS = /* css */ `
:host { all: initial; }
* { box-sizing: border-box; }
.panel {
  position: fixed; z-index: 2147483000;
  width: 340px; min-width: 300px; max-width: calc(100vw - 24px);
  max-height: calc(100vh - 24px); resize: horizontal;
  display: flex; flex-direction: column;
  font: 13px/1.35 InterVariable, Inter, ui-sans-serif, system-ui, sans-serif;
  color: #e7e7e7; background: #1c1c1c;
  border: 1px solid #2c2c2c; border-radius: 14px;
  box-shadow: 0 12px 32px rgba(0,0,0,.45);
  overflow: hidden; font-variant-numeric: tabular-nums;
}
.panel.collapsed .body, .panel.collapsed .tabs, .panel.collapsed .foot { display: none; }
.panel.collapsed { resize: none; width: auto !important; min-width: 0; }
.panel.all { width: 360px; }
.panel.all .tabs { display: none; }
.body.all { column-width: 320px; column-gap: 8px; }
.sec { break-inside: avoid; margin-bottom: 8px; border: 1px solid #333; border-radius: 10px; padding: 4px 6px 6px; }
.sec-h { display: flex; align-items: center; gap: 6px; padding: 4px 4px 6px; font-weight: 600; font-size: 12px; color: #d4d4d4; cursor: pointer; user-select: none; text-transform: uppercase; letter-spacing: .4px; }
.sec-h .n { color: #737373; font-weight: 400; }
.sec-h .chev { color: #8a8a8a; transition: transform .15s; }
.sec.closed .sec-h { padding-bottom: 4px; }
.sec.closed .sec-h .chev { transform: rotate(-90deg); }
.head {
  display: flex; align-items: center; gap: 8px;
  padding: 8px 10px 8px 12px; cursor: grab; user-select: none;
  border-bottom: 1px solid #2a2a2a; background: #202020;
}
.head:active { cursor: grabbing; }
.logo { display: inline-flex; align-items: center; gap: 6px; font-weight: 700; letter-spacing: .2px; }
.logo svg { width: 16px; height: 16px; flex: none; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #6b7280; flex: none; }
.dot.complete { background: #22c55e; }
.dot.loading { background: #eab308; animation: pulse 1s infinite; }
.dot.partial { background: #f97316; }
@keyframes pulse { 50% { opacity: .35; } }
.meta { color: #9a9a9a; font-size: 12px; margin-left: auto; white-space: nowrap; }
.icon-btn {
  all: unset; cursor: pointer; width: 22px; height: 22px; border-radius: 6px;
  display: grid; place-items: center; color: #a3a3a3; font-size: 14px;
}
.icon-btn:hover { background: #2e2e2e; color: #fff; }
.tabs { display: flex; gap: 2px; padding: 6px 8px 0; background: #1c1c1c; }
.tab {
  all: unset; cursor: pointer; flex: 1; text-align: center; padding: 6px 4px 7px;
  border-radius: 8px 8px 0 0; color: #9a9a9a; font-weight: 500; font-size: 12px;
}
.tab:hover { color: #e7e7e7; }
.tab.on { color: #fff; background: #262626; }
.tab .n { color: #737373; font-weight: 400; margin-left: 3px; }
.body { overflow: auto; padding: 8px; background: #262626; min-height: 60px; }
.body::-webkit-scrollbar { width: 8px; }
.body::-webkit-scrollbar-thumb { background: #3a3a3a; border-radius: 8px; }
.foot { padding: 7px 12px; font-size: 12px; color: #a3a3a3; border-top: 1px solid #2a2a2a; background: #202020; }
.foot b { color: #e7e7e7; font-weight: 600; }
.muted { color: #8a8a8a; }
.small { font-size: 11.5px; }
.pos { color: #4ade80; }
.neg { color: #f87171; }
.warn { color: #facc15; }
.empty { color: #8a8a8a; text-align: center; padding: 16px 8px; }

/* players */
.pl { background: #1f1f1f; border-radius: 10px; padding: 8px 10px; margin-bottom: 6px; border-left: 3px solid var(--c, #666); cursor: pointer; }
.pl.out { opacity: .45; }
.pl-top { display: flex; align-items: baseline; gap: 8px; }
.pl-nick { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; flex: 1; min-width: 0; }
.pl-money { font-weight: 600; }
.pl-sub { display: flex; flex-wrap: wrap; gap: 4px 10px; margin-top: 3px; font-size: 12px; color: #a3a3a3; }
.chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; border-radius: 6px; background: #2c2c2c; font-size: 11.5px; color: #d4d4d4; }
.chip.red { background: rgba(239,68,68,.16); color: #fca5a5; }
.chip.yellow { background: rgba(234,179,8,.16); color: #fde047; }
.chip.green { background: rgba(34,197,94,.16); color: #86efac; }
.grid { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; margin-top: 7px; padding-top: 7px; border-top: 1px dashed #333; font-size: 12px; }
.grid .k { color: #9a9a9a; }
.grid .v { text-align: right; }
.team { display: flex; justify-content: space-between; padding: 6px 10px; margin: 2px 0 8px; border-radius: 8px; background: #1b1b1b; font-size: 12px; color: #b5b5b5; }

/* chance */
.last { background: #1f1f1f; border-radius: 10px; padding: 8px 10px; margin-bottom: 8px; }
.last .t { font-size: 11px; color: #8a8a8a; text-transform: uppercase; letter-spacing: .4px; margin-bottom: 3px; }
.bar { display: flex; height: 6px; border-radius: 4px; overflow: hidden; margin: 6px 0 4px; background: #333; }
.bar i { display: block; }
.bar .g { background: #22c55e; } .bar .b { background: #ef4444; } .bar .n { background: #a3a3a3; }
.legend { display: flex; gap: 12px; font-size: 12px; color: #a3a3a3; margin-bottom: 8px; }
.card { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px; }
.card:nth-child(odd) { background: #222; }
.card .lbl { flex: 1; }
.card .cnt { color: #9a9a9a; min-width: 22px; text-align: right; }
.card.out { opacity: .35; text-decoration: line-through; }
.mood { width: 8px; height: 8px; border-radius: 50%; flex: none; }
.mood.good { background: #22c55e; } .mood.bad { background: #ef4444; } .mood.neutral { background: #a3a3a3; }
.toggle-row { display: flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 12px; color: #a3a3a3; cursor: pointer; }

/* contracts */
.ct { background: #1f1f1f; border-radius: 10px; padding: 8px 10px; margin-bottom: 6px; }
.ct.live { box-shadow: inset 0 0 0 1px rgba(234,179,8,.6); }
.ct-hidden { margin-top: 4px; }
.ct-head { display: flex; align-items: center; gap: 6px; font-size: 12px; }
.ct-head .who { font-weight: 600; }
.ct-head .res { margin-left: auto; }
.ct-sides { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 6px; font-size: 12px; }
.ct-side .h { color: #8a8a8a; font-size: 11px; margin-bottom: 2px; }
.ct-side .f { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ct-bal { margin-top: 5px; font-size: 12px; color: #a3a3a3; }

/* fields */
.fr { display: flex; align-items: center; gap: 8px; padding: 5px 8px; border-radius: 8px; }
.fr:nth-child(odd) { background: #222; }
.fr .sw { width: 10px; height: 10px; border-radius: 3px; background: var(--c, #555); flex: none; }
.fr .nm { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fr .val { font-weight: 600; }
input[type=checkbox] { accent-color: #f43f5e; margin: 0; }
`;

/** Styles injected into the page for badges on the beta's own elements. */
export const PAGE_CSS = /* css */ `
.m1h-card-badges {
  display: flex; flex-wrap: wrap; justify-content: center; gap: 3px;
  margin-top: 3px; font: 600 12px/1.25 InterVariable, Inter, system-ui, sans-serif;
  font-variant-numeric: tabular-nums; pointer-events: none;
}
.m1h-card-badges span { padding: 1px 6px; border-radius: 5px; background: rgba(0,0,0,.32); color: #e5e5e5; white-space: nowrap; }
.m1h-card-status { position: absolute; z-index: 3; top: 6px; right: 6px; pointer-events: auto; }
/* Same metrics as the beta's .credit pill (rounded-full px-2.5 py-1.5 gap-1 font-bold, rem-based),
   told apart by icon and colour: hourglass + amber = cooldown, card + green = available. */
.m1h-credit {
  display: flex; align-items: center; gap: .25rem; padding: .375rem .625rem; border-radius: 9999px;
  background: rgba(0,0,0,.15); color: #fff; white-space: nowrap; pointer-events: auto; cursor: default;
  font: 700 .75rem/1.125rem InterVariable, ui-sans-serif, system-ui, sans-serif; font-variant-numeric: tabular-nums;
}
.m1h-credit svg { width: 1rem; height: 1rem; flex: none; }
.m1h-credit.wait { color: #fcd34d; }
.m1h-credit.ok { color: #86efac; }
.m1h-chance-card {
  position: absolute; inset: 0; z-index: 2; display: grid; place-items: center; pointer-events: none;
  background: #fff; border-radius: inherit; animation: m1h-flip-y .5s ease-out;
}
.m1h-chance-card.m1h-at-1, .m1h-chance-card.m1h-at-3 { animation-name: m1h-flip-x; }
@keyframes m1h-flip-y { from { transform: perspective(400px) rotateY(90deg); } }
@keyframes m1h-flip-x { from { transform: perspective(400px) rotateX(90deg); } }
/* The card is a size container, so the result scales with the square: in split view
   the squares shrink and a fixed 22px "$ +1 500" no longer fits. */
.m1h-chance-card { container-type: size; overflow: hidden; }
.m1h-cc-money { font: 800 min(22px, 19cqw, 70cqh)/1 InterVariable, Inter, system-ui, sans-serif; white-space: nowrap; font-variant-numeric: tabular-nums; }
.m1h-chance-card.m1h-at-0 .m1h-cc-money, .m1h-chance-card.m1h-at-2 .m1h-cc-money { font-size: min(22px, 19cqh, 70cqw); }
/* Top and bottom rows are tall and narrow: write the amount bottom-to-top, like the site's labels. */
.m1h-chance-card.m1h-at-0 .m1h-cc-money, .m1h-chance-card.m1h-at-2 .m1h-cc-money { writing-mode: vertical-rl; transform: rotate(180deg); }
.m1h-cc-money.pos { color: #65a30d; } .m1h-cc-money.neg { color: #dc2626; }
.m1h-cc-icon { font-size: min(36px, 60cqmin); line-height: 1; }
/* Kept deliberately plain (no animation/filter): the beta animates tokens with
   transforms, and effects on children left ghost trails behind moving tokens. */
.m1h-tok { position: absolute; inset: 0; pointer-events: none; z-index: 1; }
/* Turn effect as a small round badge on the token's top-left edge (like ×N on the
   top-right), so the token itself stays visible: red ⊘ = skips a turn, blue ↶ = moves back. */
.m1h-tok-icon {
  position: absolute; left: -7px; top: -7px; width: 18px; height: 18px; border-radius: 50%;
  display: grid; place-items: center; color: #fff; box-shadow: 0 0 0 2px #1c1c1c;
}
.m1h-tok-icon svg { width: 12px; height: 12px; }
.m1h-tok-icon.skip { background: #dc2626; }
.m1h-tok-icon.reverse { background: #2563eb; }
.m1h-tok-dbl {
  position: absolute; right: -8px; top: -8px; min-width: 20px; padding: 1px 4px; border-radius: 9px;
  font: 800 11px/1.3 InterVariable, Inter, system-ui, sans-serif; text-align: center; color: #fff;
  background: #ca8a04; box-shadow: 0 0 0 2px #1c1c1c;
}
.m1h-tok-jail {
  position: absolute; right: -14px; bottom: -9px; padding: 1px 4px; border-radius: 9px; white-space: nowrap;
  font: 800 10.5px/1.3 InterVariable, Inter, system-ui, sans-serif; color: #fff;
  background: #dc2626; box-shadow: 0 0 0 2px #1c1c1c;
}
.m1h-pop {
  position: fixed; z-index: 2147483001; display: none; min-width: 250px; padding: 10px 12px;
  background: #1c1c1c; border: 1px solid #2f2f2f; border-radius: 12px; box-shadow: 0 10px 28px rgba(0,0,0,.5);
  font: 12.5px/1.4 InterVariable, Inter, system-ui, sans-serif; color: #d4d4d4; pointer-events: none;
  font-variant-numeric: tabular-nums;
}
.m1h-pop-grid { display: grid; grid-template-columns: 1fr auto; gap: 3px 14px; }
.m1h-pop-grid b { text-align: right; font-weight: 600; color: #f0f0f0; }
.m1h-pop-grid b.pos { color: #4ade80; } .m1h-pop-grid b.neg { color: #f87171; }
.m1h-team {
  position: absolute; left: 0; right: 0; text-align: center; pointer-events: none;
  font: 600 22px/1 InterVariable, Inter, system-ui, sans-serif; color: #e7e7e7; font-variant-numeric: tabular-nums;
}
.m1h-team.top { top: 10px; } .m1h-team.bottom { bottom: 10px; }
.m1h-mark {
  position: absolute; z-index: 1; width: 26px; height: 15px; border-radius: 8px; cursor: pointer;
  background: rgba(30,30,30,.55); box-shadow: inset 0 0 0 1.5px rgba(255,255,255,.75);
}
.m1h-mark::after {
  content: ''; position: absolute; top: 3px; right: 3px; width: 9px; height: 9px; border-radius: 50%;
  background: #fff; transition: right .12s;
}
.m1h-mark.on { background: rgba(239,68,68,.85); }
.m1h-mark.on::after { right: 14px; }
.m1h-mark.m1h-at-0 { bottom: 4px; left: 50%; transform: translateX(-50%); }
.m1h-mark.m1h-at-2 { top: 4px; left: 50%; transform: translateX(-50%); }
.m1h-mark.m1h-at-1 { left: 4px; top: 50%; transform: translateY(-50%); }
.m1h-mark.m1h-at-3 { right: 4px; top: 50%; transform: translateY(-50%); }
/* No frame on the highlighted field: dimming the rest of the board is enough. */
/* Dim everything else while a landing is highlighted. Only fields are dimmed (filter),
   never raised in z-order, so the moving token stays on top and visible. */
m1-table.m1h-choosing .field:not(.m1h-land), m1-table.m1h-choosing .corner:not(.m1h-land) {
  filter: brightness(.32) saturate(.5); transition: filter .45s ease-in-out;
}
m1-table .field, m1-table .corner { transition: filter .45s ease-in-out; }
.m1h-land-tag {
  animation: m1h-fade-in .3s ease-out;
  position: absolute; z-index: 2; padding: 1px 6px; border-radius: 7px; pointer-events: none;
  font: 800 13px/1.2 InterVariable, Inter, system-ui, sans-serif; color: #111; white-space: nowrap;
  background: #fff; box-shadow: 0 0 0 2px var(--m1h-land, #fff), 0 3px 8px rgba(0,0,0,.4);
}
/* The tag sits at the inner edge of the field (outer edges hold the price strip). */
@keyframes m1h-fade-in { from { opacity: 0; } }
.m1h-land-tag.m1h-at-0 { bottom: 4px; left: 50%; transform: translateX(-50%); }
.m1h-land-tag.m1h-at-2 { top: 4px; left: 50%; transform: translateX(-50%); }
.m1h-land-tag.m1h-at-1 { left: 4px; top: 50%; transform: translateY(-50%); }
.m1h-land-tag.m1h-at-3 { right: 4px; top: 50%; transform: translateY(-50%); }
.m1h-land-tag.m1h-at-corner { top: 6px; left: 6px; }
.m1h-deal { outline: 3px solid var(--m1h-deal, #eab308); outline-offset: -3px; }
.m1h-marked > :not(.m1h-mark):not(.m1h-field-rent) { filter: grayscale(1) brightness(.55); }
.m1h-card-badges .m1h-gender { font: 700 15px/1 system-ui, "Segoe UI Symbol", sans-serif; padding: 1px 5px; }
.m1h-card-badges .m1h-gender.m { color: #60a5fa; } .m1h-card-badges .m1h-gender.f { color: #f472b6; }
.m1h-card-badges .m1h-mfp { background: rgba(239,68,68,.28); color: #fecaca; }
.m1h-card-badges .m1h-eff { background: rgba(234,179,8,.25); color: #fde047; }
.m1h-field-rent {
  position: absolute; z-index: 1; left: 50%; transform: translateX(-50%);
  bottom: 2px; padding: 0 4px; border-radius: 4px; pointer-events: none;
  font: 700 10px/14px InterVariable, Inter, system-ui, sans-serif; color: #fff;
  background: rgba(20,20,20,.78); white-space: nowrap; font-variant-numeric: tabular-nums;
}
`;
