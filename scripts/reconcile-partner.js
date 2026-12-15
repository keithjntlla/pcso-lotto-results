// Offline reconciliation of previously downloaded, dated official monthly pages.
// Explicit output directory prevents modifying the published checkout by accident.
const fs = require('node:fs');
const path = require('node:path');
const { parsePartner } = require('./updater/partner');
const { GAMES, mergeDraws, updateLegacy } = require('./updater/feeds');
function reconcile(cache, output) {
  if (!cache || !output) throw Error('Usage: node scripts/reconcile-partner.js <audit-cache> <output-data-directory>');
  const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
  const write = (p, data) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(data, null, 2)+'\n'); };
  const observed = new Date().toISOString();
  const today = new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  const first = new Date(Date.parse(today)-6*86400000).toISOString().slice(0,10);
  const incoming = [], months = [];
  for (const filename of fs.readdirSync(cache).filter(f => /^month-\d{4}-\d{2}\.html$/.test(f)).sort()) {
    const month = filename.slice(6,13);
    const draws = parsePartner(fs.readFileSync(path.join(cache, filename), 'utf8'), 'month', month).filter(d => d.date <= today);
    incoming.push(...draws); months.push({ month, count: draws.length });
  }
  if (!incoming.length) throw Error('No valid official monthly history; refusing empty publication');
  const old = GAMES.flatMap(g => read(path.join(cache, `${g}.json`)).draws);
  const draws = mergeDraws(old, incoming);
  const audit = { checkedAt: observed, provider: 'PCSO LottoMatik', months,
    conflicts: draws.filter(d => d.conflict).map(d => ({ gameId:d.gameId,date:d.date,drawTime:d.drawTime,combination:d.combination,sourceUrl:d.sourceUrl })),
    counts: Object.fromEntries(GAMES.map(g => [g, Object.fromEntries(['LegacyUnverified','Provisional','OfficialConfirmed'].map(c => [c,draws.filter(d => d.gameId === g && d.confirmation === c).length]))])) };
  const coverage = { historicalStart: '2016-01-01', partnerReconciliation: audit,
    unresolved: ['Partner history before 2023 unavailable (HTTP 404). Main PCSO direct requests blocked (HTTP 403).', 'Monthly availability does not prove every scheduled draw was held. Missing draws remain explicit gaps.'] };
  for (const game of GAMES) {
    const perGame = draws.filter(d => d.gameId === game);
    write(path.join(output, 'v2', `results-${game}.json`), { schemaVersion:2,generatedAt:observed,coverage,draws:perGame });
    const name = game === '3d' ? 'results.json' : `results-${game}.json`;
    const legacy = read(path.join(output, name)); // Require existing legacy history, never replace it with an empty seed.
    write(path.join(output, name), updateLegacy(legacy, perGame));
  }
  write(path.join(output,'v2','latest.json'),{ schemaVersion:2,generatedAt:observed,coverage,draws:draws.filter(d => d.date >= first && d.date <= today) });
  write(path.join(output,'partner-reconciliation.json'),audit);
  console.log(JSON.stringify({ records:draws.length,official:draws.filter(d => d.confirmation === 'OfficialConfirmed').length,conflicts:audit.conflicts.length,months:months.length }));
  return audit;
}
if (require.main === module) reconcile(...process.argv.slice(2));
module.exports = { reconcile };
