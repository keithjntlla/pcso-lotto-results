const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parsePartner } = require('./partner');
const { mergeDraws, updateLegacy, OFFICIAL } = require('./feeds');
const row = { lottery:'LOTTO42',drawDate:'2026-12-15',drawTime:'21:00:00+08',result:['11','28','42','15','18','31'],jackpot:0,totalWinners:0 };
const page = (draws=[row], month='2026-12') => `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({props:{pageProps:{kind:'month',month,draws}}})}</script>`;
test('official partner validates requested period, numbers, times and duplicate identities', () => {
  const parsed = parsePartner(page(), 'month','2026-12')[0];
  assert.equal(parsed.confirmation,'OfficialConfirmed'); assert.equal(parsed.winners,null); assert.equal(parsed.jackpotCentavos,null);
  for (const html of [page([row,row]),page([{...row,drawDate:'2026-11-15'}]),page([{...row,result:['11','11','42','15','18','31']}]),page([{...row,drawTime:'14:00:00+08'}])]) assert.throws(() => parsePartner(html,'month','2026-12'));
});
test('positive published jackpot allows genuinely zero winners', () => {
  const d = parsePartner(page([{...row,jackpot:43872808.25}]),'month','2026-12')[0];
  assert.equal(d.jackpotCentavos,4387280825); assert.equal(d.winners,0);
});
test('cross-provider disagreement stays visible and cannot change legacy output', () => {
  const partner = parsePartner(page(),'month','2026-12')[0];
  const main = {...partner,sourceUrl:OFFICIAL,combination:'01-02-03-04-05-06',observedAt:'2026-12-15T00:00:00Z'};
  const merged = mergeDraws([main],[partner]);
  assert.equal(merged[0].combination,main.combination); assert.equal(merged[0].conflict,true);
  assert.deepEqual(updateLegacy([],merged),[]);
});
test('equivalent six-ball order preserves existing confirmed financials', () => {
  const partner = parsePartner(page(),'month','2026-12')[0];
  const old = {...partner,combination:'31-18-15-42-28-11',sourceUrl:OFFICIAL,jackpotCentavos:12345,winners:2,revision:'old'};
  const d = mergeDraws([old],[partner])[0];
  assert.equal(d.conflict,false);assert.equal(d.jackpotCentavos,12345);assert.equal(d.winners,2);
});
test('known official financial disagreement is visible and preserves main PCSO', () => {
  const partner = parsePartner(page([{...row,jackpot:43872808.25}]),'month','2026-12')[0];
  const main = {...partner,sourceUrl:OFFICIAL,jackpotCentavos:12345,observedAt:'2026-12-15T00:00:00Z'};
  const merged = mergeDraws([main],[partner])[0];
  assert.equal(merged.conflict,true);assert.equal(merged.jackpotCentavos,12345);
});
