const { makeDraw, normalizeCombination, iso } = require('./feeds');
const BASE = 'https://lottomatik.pcso.gov.ph/lotto-results/';
const GAMES = { '2DL': '2d', '3DL': '3d', '4DL': '4d', '6DL': '6d', LOTTO42: '642', ML45: '645', SL49: '649', GL55: '655', UL58: '658' };
const DAYS = { '4d': [1,3,5], '6d': [2,4,6], '642': [2,4,6], '645': [1,3,5], '649': [2,4,0], '655': [1,3,6], '658': [2,5,0] };
function parsePartner(html, kind, period) {
  const raw = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/)?.[1];
  if (!raw) throw Error('PCSO LottoMatik data missing');
  const props = JSON.parse(raw).props.pageProps;
  if (props.kind !== kind || props[kind === 'day' ? 'date' : 'month'] !== period || !Array.isArray(props.draws)) throw Error('PCSO LottoMatik returned wrong period');
  const seen = new Set();
  return props.draws.map(d => {
    const game = GAMES[d.lottery], date = iso(d.drawDate);
    const time = { '14:00:00+08': '2PM', '17:00:00+08': '5PM', '21:00:00+08': '9PM' }[d.drawTime];
    const validDate = kind === 'day' ? date === period : date?.startsWith(period + '-');
    const combination = game && Array.isArray(d.result) ? normalizeCombination(game, d.result.join('-')) : null;
    if (!validDate || !combination || !time || (DAYS[game] && (!DAYS[game].includes(new Date(date+'T00:00:00Z').getUTCDay()) || time !== '9PM'))) throw Error('Invalid PCSO LottoMatik draw');
    const key = `${game}/${date}/${time}`;
    if (seen.has(key)) throw Error('Duplicate PCSO LottoMatik draw');
    seen.add(key);
    const cents = Number(d.jackpot) * 100;
    const money = Number.isSafeInteger(Math.round(cents)) && Number.isFinite(cents) && cents > 0 && Math.abs(cents - Math.round(cents)) < 0.001 ? Math.round(cents) : null;
    const winners = Number.isSafeInteger(d.totalWinners) && d.totalWinners >= 0 && (d.totalWinners > 0 || money !== null) ? d.totalWinners : null;
    return makeDraw(game, date, time, combination, 'OfficialConfirmed', BASE + period.replace('-', kind === 'month' ? '/' : '-'), 'PCSO LottoMatik', game.endsWith('d') ? null : money, winners);
  });
}
async function partnerRange(start, end) {
  const draws = [];
  for (let month = start.slice(0,7); month <= end.slice(0,7);) {
    const url = BASE + month.replace('-', '/');
    const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error(`PCSO LottoMatik HTTP ${response.status} for ${month}`);
    draws.push(...parsePartner(await response.text(), 'month', month).filter(d => d.date >= start && d.date <= end));
    const next = new Date(month+'-01T00:00:00Z'); next.setUTCMonth(next.getUTCMonth()+1);
    month = next.toISOString().slice(0,7);
    if (month <= end.slice(0,7)) await new Promise(r => setTimeout(r, 400));
  }
  return draws;
}
module.exports = { parsePartner, partnerRange, BASE };
