const fs = require('fs');
const vm = require('vm');
const path = require('path');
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
  alert(){}, localStorage: { getItem: () => null, setItem(){} }, setInterval: () => 0, console,
  URL, URLSearchParams, btoa, atob, escape, unescape, encodeURIComponent, decodeURIComponent };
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

console.log(fails ? `\n${fails} FAILURES` : '\nALL UI SMOKE TESTS PASS');
process.exit(fails ? 1 : 0);
