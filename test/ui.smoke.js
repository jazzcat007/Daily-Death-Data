const fs = require('fs');
const vm = require('vm');
const path = require('path');
(async () => {
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

// --- minimal DOM shim ----------------------------------------------------
function el(id){
  const e = { id, value: '', innerHTML: '', textContent: '', dataset: {},
    addEventListener(){}, style: {} };
  e._tbody = { innerHTML: '' };
  e.querySelector = () => e._tbody;
  return e;
}
const ids = ['sex','birthdate','heightFeet','heightInches','weight','today','age','bmi',
  'daily-risk','odds-today','annual-risk','next-birthday','cum-bars','surv-list','life-exp',
  'median-date','median-countdown','days-lived','factor-table','bday-table','chart',
  'presetDefault','presetNeutral','copyLink'].concat(
  ['smoking','diet','activity','alcohol','sleep','healthcare','family','stress','serious','social'].map(f => 'f-' + f));
const elems = {};
ids.forEach(i => elems[i] = el(i));

const sandbox = { document: { getElementById: id => elems[id] || (elems[id] = el(id)) },
  location: { href: 'file:///x/index.html', search: '' }, history: { replaceState(){} },
  alert(){}, localStorage: { _s: {}, getItem(k){ return this._s[k] ?? null; }, setItem(k, v){ this._s[k] = String(v); } }, setInterval: () => 0, console,
  URL, URLSearchParams, btoa, atob, escape, unescape, encodeURIComponent, decodeURIComponent,
  setTimeout, Date, Math, JSON, fetch: async () => ({ ok: true, status: 200, json: async () =>
    JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'nchs_rows.json'), 'utf8')) }) };
sandbox.window = sandbox; sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(script, sandbox);

let fails = 0;
const ok = (name, cond, extra) => { if (!cond) { fails++; console.log('FAIL', name, extra ?? ''); } else console.log('pass ', name, extra ?? ''); };

// select options built
ok('factor options built', elems['f-diet'].innerHTML.includes('<option') && elems['f-diet'].innerHTML.includes('Fast-food / UPF heavy'));
// boot populated readouts without throwing
ok('daily risk populated', elems['daily-risk'].innerHTML.includes('Chance of dying TODAY'), elems['daily-risk'].innerHTML.slice(0, 60));
ok('age populated', /Age:/i.test(elems['age'].innerHTML), elems['age'].innerHTML.slice(0, 80));
ok('bmi populated', elems['bmi'].innerHTML.includes('BMI'), elems['bmi'].innerHTML.slice(0, 60));
ok('odds populated', /1 in/.test(elems['odds-today'].innerHTML));
ok('factors table TOTAL', elems['factor-table']._tbody.innerHTML.includes('TOTAL'));
ok('bdays table rows', elems['bday-table']._tbody.innerHTML.includes('avg'), 'rows=' + (elems['bday-table']._tbody.innerHTML.match(/<tr>/g) || []).length);
ok('bday rows = 9', (elems['bday-table']._tbody.innerHTML.match(/<tr>/g) || []).length === 9);
ok('chart polylines', elems['chart'].innerHTML.includes('polyline') && elems['chart'].innerHTML.includes('points') && elems['chart'].innerHTML.includes('now'));
ok('median populated', /\d{4}/.test(elems['median-date'].textContent), elems['median-date'].textContent);
ok('countdown populated', /sunrises/.test(elems['median-countdown'].innerHTML));
ok('cum bars populated', elems['cum-bars'].innerHTML.includes('10 years'));
ok('life exp populated', /Remaining life expectancy/.test(elems['life-exp'].innerHTML));

// wait for boot's async refreshData to land the live calibration
await new Promise(r => setTimeout(r, 60));

// deniability guard: page must never tie the defaults to a specific person's records
{
  const htmlText = html.toLowerCase();
  const leaks = ['public physical', 'physician memo', 'reported by ap', 'june 2026', 'april 2025', 'white house physical', 'presidential', 'his latest physical'];
  const studies = ['thun', 'pirie', 'lancet', 'bmj', 'nejm', 'kivimäki', 'holt-lunstad', 'al-aly', 'wilper', 'cappuccio', 'jags', 'ajph', 'nature medicine', 'gbmc', 'wood/gbd', 'sofi', 'global bmi', 'terry et al'];
  const found = [...new Set([...leaks, ...studies].filter(l => htmlText.includes(l)))];
  ok('no identifying hints on page', found.length === 0, found.join(', ') || 'clean');
  // but the neutral placeholder must exist
  ok('weight note neutral', html.includes('preloaded dossier'));
}

// interaction: switch to female & recompute without error
elems['sex'].value = 'f';
sandbox.update();
ok('female recompute ok', elems['daily-risk'].innerHTML.includes('Chance of dying TODAY'));
elems['sex'].value = 'm';

// invalid birthdate → error path
elems['birthdate'].value = '2999-01-01';
sandbox.update();
ok('invalid date error shown', elems['age'].textContent.includes('valid birth date'));
ok('error clears other fields', elems['daily-risk'].textContent === '');
// restore
elems['birthdate'].value = '1946-06-14';
sandbox.update();
ok('restore ok', elems['daily-risk'].innerHTML.includes('%'));

ok('live chip populated', elems['feed-chip'].innerHTML.includes('LIVE') && elems['feed-chip'].innerHTML.includes('×'), elems['feed-chip'].innerHTML.slice(0, 90));
ok('factor table shows calibration', elems['factor-table']._tbody.innerHTML.includes('Live mortality calibration'));

// feed failure path → falls back to cache
sandbox.fetch = async () => ({ ok: false, status: 503, json: async () => [] });
await sandbox.refreshData(true);
await new Promise(r => setTimeout(r, 20));
ok('feed failure uses cache', elems['feed-chip'].innerHTML.includes('cached calibration'));

console.log(fails ? `\n${fails} FAILURES` : '\nALL UI SMOKE TESTS PASS');
process.exit(fails ? 1 : 0);
})();
