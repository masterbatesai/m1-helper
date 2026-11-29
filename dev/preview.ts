// Dev-only visual preview: fake table DOM + synthetic game history.
import { Controller } from '../src/controller';
import { mountUi } from '../src/ui/app';

const titles = ['Старт','Chanel','Шанс','Boss','Налог','Mercedes','Adidas','Шанс','Puma','Lacoste','Тюрьма','VK','Rockstar','Facebook','Twitter','Audi','Coca-Cola','Шанс','Pepsi','Fanta','Портал','American Airlines','Шанс','Lufthansa','British Airways','Ford','Max Burgers','Burger King','Rovio','KFC','В тюрьму','Holiday Inn','Radisson','Шанс','Novotel','Land Rover','Шанс','Nokia','Налог','BlackBerry'];
const special = new Set([0,2,4,7,10,17,20,22,30,33,36,38]);
let g = 0, inG = 0;
const fields = titles.map((title, i) => {
  if (special.has(i)) return { type: i===0?'start':i===10||i===30?'jail':'special', title };
  const f = { type: 'field', group: g, title, image: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 40'><text x='30' y='26' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='700'>${title.slice(0,6)}</text></svg>`)}` }; if (++inG === 3 || (g===0 && inG===2)) { g++; inG = 0; } return f;
});
const groups: Record<string, unknown> = {};
for (let i = 0; i < 10; i++) groups[i] = { buy: 600 + i*200, buy_last: 600 + i*200, levels: [20,100,300,900,1600,2500], levelUpCost: 500 + i*100 };
const T = (type: string, text: string, range?: number[]) => ({ type, text, range, rangeStep: 250 });
const chance_cards = [T('cash_in','%username% получает возврат налога %sum%',[250,1000]),T('cash_in','%username% находит %sum%',[250,1000]),T('cash_in','Дивиденды %sum%',[500,1500]),T('cash_in','Лотерея %sum%',[500,1500]),T('cash_in','Конкурс %sum%',[500,1500]),T('cash_out','%username% платит за образование %sum%',[250,1000]),T('cash_out','Распродажа %sum%',[250,1000]),T('cash_out','Казино %sum%',[500,1500]),T('cash_out','Автомобиль %username% поцарапали, ремонт %sum%',[500,1500]),T('repair','Ремонт'),T('jail','Арест'),T('teleport','Путешествие'),T('teleport','Телепортация'),T('move_skip','Уснул'),T('move_skip','Уронил кубики'),T('insurance','Страховка'),T('birthday','День рождения'),T('reverse','Забыл дома')];
const config = { startCash: 15000, roundCash: 2000, coeff_mortgage: 0.5, coeff_unmortgage: 1.2, roundTaxes: [{round:45,tax:0}], incomeTaxes: [{round:60,tax_rate:0.25},{round:75,tax_rate:0.5}], fields, groups, chance_cards, WORMHOLE_EXTRA_DESTINATION_COST: 500 };
const uids = [101, 202, 303, 404];
const owned: Record<string, unknown> = {};
[1,3,5,8,9,11,13,14,16,18,21,24,25,26,28,29,31,34,35,37].forEach((f,i)=> owned[f] = { owner: uids[i%4], level: i%5, mortgaged: i%7===0 });
const players = uids.map((u,i)=>({ user_id:u, status:0, team:i%2, jailed:i===2, unjailAttempts:1, position:i*7, money:[1837,2363,1453,8808][i], can_use_credit:i===1, credit_payRound:i===3?70:false, credit_toPay:i===3?5500:0, credit_nextTakeRound:i===0?66:0, doublesRolledAsCombo:i===1?2:0 }));
const status = (round:number) => ({ players, round, action_player: 101, fields: owned, viewers: 12 });
const lines: unknown[] = [{ id:0, events:[], time:{ ts_start: Date.now()-47*60000, ts_now: Date.now() }, status: status(1), config, flags:{ game_2x2:1 } }];
let id = 1;
const push = (events: unknown[], round: number) => lines.push({ id: id++, events, status: status(round), time:{ ts_now: Date.now() } });
for (let r = 1; r <= 57; r++) {
  push([{ type:'rollDices', user_id: uids[r%4], dices:[r%6+1,(r*3)%6+1] }, { type:'payRentSuccess', user_id: uids[r%4], to: uids[(r+1)%4], money: 200 + (r*137)%3000, field: [31,37,34,39,13,16][r%6] }], r);
  if (r % 9 === 0) push([{ type:'startBypass', user_id: uids[r%4], money: 2000 }], r);
  if (r % 3 === 0) push([{ type:'chance', user_id: uids[r%4], chance_id: (r/3)%18, money: 750 }], r);
}
push([{ type:'chance', user_id: 303, chance_id: 13 }], 57);
[[101,202,[5],0,[12],1500,'contract_accepted'],[303,404,[21,23],0,[],4000,'contract_accepted'],[202,101,[],3000,[37],0,'contract_declined']].forEach(([a,b,of,om,inf,im,res],k)=>{
  const c = { from:a, to:b, out_fields:of, out_money:om, in_fields:inf, in_money:im };
  lines.push({ id: id++, events:[{ type:'contract', user_id:a, to:b }], status: { ...status(20+k*10), current_move:{ contract: c } } });
  lines.push({ id: id++, events:[{ type: res, user_id:b, to:a, contract: res==='contract_accepted'?c:undefined }], status: status(20+k*10) });
});
let demo = lines.map(l => JSON.stringify(l)).join('\n');

// Fake beta board: 36 side fields with .field.side-S.side-index-I
const board = document.querySelector('.board-grid')!;
const cell = 74, corner = 110, size = corner * 2 + cell * 9;
for (let side = 0; side < 4; side++) for (let i = 0; i < 9; i++) {
  const f = document.createElement('div');
  f.className = `field side-${side} side-index-${i}`;
  const id = side * 10 + i + 1;
  const along = corner + i * cell;
  const pos = side === 0 ? { left: along, top: 0, w: cell, h: corner } : side === 1 ? { left: size - corner, top: along, w: corner, h: cell } : side === 2 ? { left: size - corner - (i + 1) * cell, top: size - corner, w: cell, h: corner } : { left: 0, top: size - corner - (i + 1) * cell, w: corner, h: cell };
  Object.assign(f.style, { position: 'absolute', left: pos.left + 'px', top: pos.top + 'px', width: pos.w - 2 + 'px', height: pos.h - 2 + 'px' });
  f.innerHTML = `<div class="body">${titles[id]}</div>`;
  board.appendChild(f);
}
for (const [name, left, top] of [['start', 0, 0], ['jail', size - corner, 0], ['jackpot', size - corner, size - corner], ['jail.goto', 0, size - corner]] as const) {
  const c = document.createElement('div'); c.className = 'corner ' + name;
  Object.assign(c.style, { position: 'absolute', left: left + 'px', top: top + 'px', width: corner - 2 + 'px', height: corner - 2 + 'px', background: '#ddd' });
  board.appendChild(c);
}
location.hash = '#/22/previewGame';
const ctl = new Controller(async () => demo, async ids => ids.map((id, i) => ({ user_id: id, gender: i % 2, mfp: i === 3 ? 2 : 0, games: 300 + i * 50, wins: 120 + i * 10 })));
mountUi(ctl);
ctl.live({ config: config as never, flags: { game_2x2: 1 }, status: status(57) as never, time: { ts_start: Date.now()-47*60000, ts_now: Date.now() } });
(window as any).__ctl = ctl;
// Simulate a live deal between other players: the live packet hides the details, the demo has them.
(window as any).__roll = (user: number, dices: number[], mean: number) => {
  ctl.live({ id: id++, events: [{ type: 'rollDices', user_id: user, dices, mean_position: mean }], status: status(57) } as never);
};
(window as any).__chance = (user: number, mean: number, chance_id: number, money?: number, dest?: number) => {
  ctl.live({ id: id++, events: [{ type: 'rollDices', user_id: user, dices: [1, 2], mean_position: mean }, { type: 'chance', user_id: user, chance_id, money, mean_position: dest }], status: status(57) } as never);
};
// Like a live packet: the chance event has no destination; the status has the player's new position.
(window as any).__chanceLive = (user: number, mean: number, chance_id: number, dest: number) => {
  const st = status(57); st.players = st.players.map(pl => pl.user_id === user ? { ...pl, position: dest } : pl);
  ctl.live({ id: id++, events: [{ type: 'rollDices', user_id: user, dices: [1, 2], mean_position: mean }, { type: 'chance', user_id: user, chance_id }], status: st } as never);
};
// «М1» resolved in the same packet as the roll (live): roll → Chance → mrMonopoly → status position.
(window as any).__m1Same = (user: number, mean: number, dest: number) => {
  const st = status(57); st.players = st.players.map(pl => pl.user_id === user ? { ...pl, position: dest } : pl);
  ctl.live({ id: id++, events: [{ type: 'rollDices', user_id: user, dices: [2, 6, 5], mean_position: mean }, { type: 'chance', user_id: user, chance_id: 4, money: 500 }, { type: 'mrMonopoly', user_id: user }], status: st } as never);
};
// Triple: roll, then (next packet) the chosen field.
(window as any).__triple = (user: number, dest: number) => {
  ctl.live({ id: id++, events: [{ type: 'rollDices', user_id: user, dices: [3, 3, 3], mean_position: 21 }, { type: 'chooseFieldToMove', user_id: user }], status: status(57) } as never);
  const st = status(57); st.players = st.players.map(pl => pl.user_id === user ? { ...pl, position: dest } : pl);
  setTimeout(() => ctl.live({ id: id++, events: [{ type: 'fieldToMoveChoosed', user_id: user, field_id: dest }], status: st } as never), 300);
};
(window as any).__liveDeal = () => {
  const pid = id++;
  const c = { from: 404, to: 202, out_fields: [16, 18], out_money: 0, in_fields: [26], in_money: 2500 };
  const live = { id: pid, events: [{ type: 'contract', user_id: 404, to: 202 }], status: { ...status(57), current_move: {} } };
  demo += '\n' + JSON.stringify({ ...live, status: { ...status(57), current_move: { contract: c } } });
  ctl.live(live as never);
  (window as any).__accept = () => ctl.live({ id: id++, events: [{ type: 'contract_accepted', user_id: 202, to: 404, contract: c }], status: status(57) } as never);
};
