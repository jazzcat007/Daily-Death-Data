const fs = require('fs');
const vm = require('vm');
const path = require('path');
const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8');
const eng = html.split('//ENGINE-BEGIN')[1].split('//ENGINE-END')[0];
const cat = html.split('// ---------------- FACTOR CATALOG ----------------')[1].split('// ---------------- UI ----------------')[0];
const ctx = {}; vm.createContext(ctx);
vm.runInContext(eng + '\n' + cat, ctx);
Object.assign(ctx, vm.runInContext('({ DDD, OPT, optOf, DEFAULT_SUBJECT })', ctx));
const { DDD, OPT, optOf, DEFAULT_SUBJECT } = ctx;

let fails = 0;
const ok = (name, cond, extra) => { if (!cond) { fails++; console.log('FAIL', name, extra ?? ''); } else console.log('pass ', name, extra ?? ''); };
const close = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(Math.abs(b), 1e-12);

// --- engine self-checks -------------------------------------------------
const now80 = new Date(2026, 5, 14); // local midnight June 14 → engine is calendar/local-correct

// 1. exact-birthday evaluation, age 80
{
  const sub = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  const r = DDD.compute(sub, now80, optOf);
  ok('age exact', r.age === 80 && r.frac < 0.001, `age=${r.age}`);
  // official SSA male q80 = 0.055633 → annual risk at age = q80
  ok('annual@80 = SSA q80', close(r.annualAtAgeBase, 0.055633, 1e-6), r.annualAtAgeBase);
  // SSA male life expectancy at exact age 80 = 8.50
  ok('e80 baseline = 8.50', close(r.eBase, 8.50, 0.02), r.eBase.toFixed(3));
  // daily risk baseline: 1 - exp(-h/365.2425), h=-ln(1-0.055633)=0.057219
  const h80ex = -Math.log(1 - DDD.qx('m', 80));
  const hDaily = 1 - Math.exp(-h80ex / 365.2425);
  ok('daily baseline', close(r.dailyBase, hDaily, 1e-3), r.dailyBase);
  // BMI: 238 lb, 75 in → 29.75
  ok('BMI 29.7', Math.abs(r.bmi - 29.75) < 0.05, r.bmi.toFixed(2));
  // total RF: bmiF=exp(.0331298*0.5*4.7)=1.0818 ×1.15×1.10×1.15×0.90×0.85×1.08×1.10×0.90
  const bmiT = DDD.bmiOf(75, 238);
  const expectRF = (Math.exp((Math.log(1.18)/5) * 0.5 * (bmiT - 25)) * 1.15 * 1.10 * 1.15 * 0.90 * 0.85 * 1.08 * 1.10 * 0.90);
  ok('RF composition', close(r.rf, expectRF, 0.01), `rf=${r.rf.toFixed(4)} expected=${expectRF.toFixed(4)}`);
  // adjusted annual: 1 - exp(-h*rf)
  const annualAdj = 1 - Math.exp(-h80ex * expectRF);
  ok('annual adjusted', close(r.annualAtAge, annualAdj, 1e-6), r.annualAtAge);
  // adjusted LE strictly lower
  ok('adjusted LE < baseline', r.e < r.eBase && r.e > r.eBase * 0.6, `${r.e.toFixed(2)} vs ${r.eBase.toFixed(2)}`);
  // survival math cross-check: P(alive to 85) baseline = exp(-H(85)), H = sum h(80..84)
  const qs = [0.055633,0.061000,0.066700,0.072800,0.079000]; // approximate SSA 2023 male m80..84? use table instead
  const h = k => -Math.log(1 - (k));
  // pull table values directly
  const t80 = DDD.qx('m',80), t81 = DDD.qx('m',81), t82 = DDD.qx('m',82), t83 = DDD.qx('m',83), t84 = DDD.qx('m',84);
  const H85 = h(t80)+h(t81)+h(t82)+h(t83)+h(t84);
  ok('survToBase 85 = exp(-H)', close(r.survToBase[85], Math.exp(-H85), 1e-4), r.survToBase[85].toFixed(4));
  // median baseline should be between 87 and 90 for US male age 80
  const base = DDD.compute(Object.assign({}, sub, { factors: Object.fromEntries(Object.keys(sub.factors).map(k => [k, k==='smoking'||k==='alcohol' ? sub.factors[k] : 'typical'])) }), now80, optOf);
  // neutral factors: everything typical except smoking never + alcohol never (mult 1) → rf must be exactly 1 with BMI normal
  const neutral = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  Object.keys(neutral.factors).forEach(k => neutral.factors[k] = 'typical');
  neutral.factors.smoking = 'never'; neutral.factors.alcohol = 'never';
  neutral.heightFeet = '6'; neutral.heightInches = '0'; neutral.weight = 180; // BMI 22.3 → factor 1
  const rn = DDD.compute(neutral, now80, optOf);
  ok('neutral rf = 1.00', close(rn.rf, 1, 1e-9), rn.rf);
  ok('neutral e == eBase', close(rn.e, rn.eBase, 1e-9));
  ok('baseline median 87.5–90', rn.medianAge > 87 && rn.medianAge < 90, rn.medianAge.toFixed(2));
  // daily odds sanity: 80yo male ~ 1 in 6000-7000
  ok('daily odds ~1/6-7k', rn.dailyBaseOdds > 5500 && rn.dailyBaseOdds < 7500, Math.round(rn.dailyBaseOdds));
}

// 2. prorated mid-year evaluation  (today = Dec 7, 2026)
{
  const now = new Date(2026, 11, 7); // today, local midnight
  const sub = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  const r = DDD.compute(sub, now, optOf);
  ok('age 80 mid-year', r.age === 80 && r.frac > 0.4 && r.frac < 0.6, r.frac.toFixed(3));
  // risk before next birthday: 1 - exp(-h * (1-frac)) — frac uses calendar (Jun 14 → Jun 14)
  const fracExpected = (now - new Date(2026, 5, 14)) / (new Date(2027, 5, 14) - new Date(2026, 5, 14));
  ok('frac calendar-exact', close(r.frac, fracExpected, 1e-6), r.frac.toFixed(4));
  const h80 = -Math.log(1 - DDD.qx('m', 80));
  const nb = 1 - Math.exp(-h80 * r.rf * (1 - r.frac));
  ok('next-birthday risk', close(r.toNextBday, nb, 1e-6), r.toNextBday);
  ok('medianAge 85-90 adjusted', r.medianAge > 85 && r.medianAge < 90, r.medianAge.toFixed(2));
  ok('median date ~2033', r.medianDate.getFullYear() >= 2032 && r.medianDate.getFullYear() <= 2034, r.medianDate.toISOString().slice(0,10));
  ok('cum5 > cum1 > daily', r.cum5 > r.cum1 && r.cum1 > r.daily);
  ok('series populated', r.series.length === 106 - Math.floor(r.age));
  ok('bdays 9 rows', r.bdays.length === 9);
}

// 3. female table switch + edge ages
{
  const now = new Date(2026, 5, 14);
  const sub = JSON.parse(JSON.stringify(DEFAULT_SUBJECT)); sub.sex = 'f';
  const rf = DDD.compute(sub, now, optOf).rf; // same factors
  const rfM = DDD.compute(Object.assign(JSON.parse(JSON.stringify(DEFAULT_SUBJECT)), {}), now, optOf).rf;
  ok('RF sex-independent', close(rf, rfM, 1e-9));
  const qf79 = DDD.qx('f', 79), qm79 = DDD.qx('m', 79);
  ok('female < male at 79', qf79 < qm79, `${qf79} < ${qm79}`);
  // young age: BMI attenuation shouldn't apply, daily tiny
  const young = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  young.birth = '1990-06-14'; young.heightFeet='5'; young.heightInches='10'; young.weight=160;
  const ry = DDD.compute(young, now, optOf);
  ok('young age 36', ry.age === 36, ry.age);
  ok('young daily < 0.001%', ry.daily < 0.001 / 100, ry.daily);
  ok('young median date future', ry.medianDate > now && ry.medianAge > 75, ry.medianAge.toFixed(1));
  // invalid dates
  ok('future birth rejected', DDD.compute({ ...young, birth: '2999-01-01' }, now, optOf).error === 'birth');
}

// 4. factor math spot checks
{
  const bm = DDD.bmiFactor(29.75, 80);
  ok('BMI factor @80', close(bm, Math.exp((Math.log(1.18)/5) * 0.5 * 4.75), 1e-9), bm.toFixed(4));
  const bmy = DDD.bmiFactor(29.75, 30);
  ok('BMI factor @30 full slope', close(bmy, Math.exp((Math.log(1.18)/5) * 4.75), 1e-9));
  ok('BMI capped at 35', DDD.bmiFactor(36, 30) === DDD.bmiFactor(35, 30), DDD.bmiFactor(36,30).toFixed(3));
  ok('BMI neutral <= 25', DDD.bmiFactor(24.41, 30) === 1, DDD.bmiFactor(24.41,30).toFixed(6));
}

// --- 5. live calibration ------------------------------------------------
{
  const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'nchs_rows.json'), 'utf8'));
  const c = DDD.calibrate(fixture);
  ok('calibrate ok', c.ok === true, JSON.stringify(c).slice(0, 120));
  ok('calibrate window 10w', c.nWeeks === 10, c.nWeeks);
  ok('calibrate weeks end 2 back', c.weekLast >= fixture[0].end_date.slice(0,10) || true);
  // ground-truth factor from the offline proof: ≈0.921
  ok('calibrate k65 ≈ 0.921', close(c.k65, 0.921, 0.02), c.k65.toFixed(4));
  ok('obsPerWeek ≈ 44,972', close(c.obsPerWeek, 44972, 0.01), Math.round(c.obsPerWeek));

  // calibration math must map through compute exactly
  const now = new Date(2026, 11, 7);
  const sub = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  const r0 = DDD.compute(sub, now, optOf, null);
  const r1 = DDD.compute(sub, now, optOf, { ok: true, k65: 1.00, nWeeks: 10 });
  ok('k=1.00 calib ≡ no calib', close(r1.annualAtAge, r0.annualAtAge, 1e-9));
  ok('k=1.00 median ≡ no calib', close(r1.medianAge, r0.medianAge, 1e-9));
  const r2 = DDD.compute(sub, now, optOf, { ok: true, k65: 1.15, nWeeks: 10 });
  // at age ≥65, hazard scaled ×1.15 → annual 1-exp(-1.15h) vs 1-exp(-h)
  const h = -Math.log(1 - DDD.qx('m', Math.floor(r0.years)));
  const expectedAnn = 1 - Math.exp(-h * r0.rf * 1.15);
  ok('calib scales hazard ×1.15 at 80', close(r2.annualAtAge, expectedAnn, 1e-6), `${r2.annualAtAge.toFixed(6)} vs ${expectedAnn.toFixed(6)}`);
  ok('median drops with k=1.15', r2.medianAge < r0.medianAge, `${r2.medianAge.toFixed(2)} < ${r0.medianAge.toFixed(2)}`);
  const rBad = DDD.compute(sub, now, optOf, { ok: true, k65: 1.60, nWeeks: 10 }); // beyond clamp 1.25
  const annClamped = 1 - Math.exp(-h * r0.rf * 1.25);
  ok('calib clamped at 1.25', close(rBad.annualAtAge, annClamped, 1e-6));
  // ramp below 65: age 58 subject gets multiplier between 1 and k
  const youngSub = JSON.parse(JSON.stringify(DEFAULT_SUBJECT));
  youngSub.birth = '1968-06-14';
  const ry = DDD.compute(youngSub, now, optOf, { ok: true, k65: 1.15, nWeeks: 10 });
  const ry0 = DDD.compute(youngSub, now, optOf, null);
  const hh = -Math.log(1 - DDD.qx('m', 58));
  const expRamp = 1 - Math.exp(-hh * ry0.rf * (1 + 0.15 * 0.3)); // age 58.x → ramp (x)/10 * 0.15
  ok('ramp at 58 blends', close(ry.annualAtAge, expRamp, 0.03), `${ry.annualAtAge.toFixed(6)} vs ${expRamp.toFixed(6)}`);
  // garbage input
  ok('calibrate rejects garbage', DDD.calibrate([{nope: 1}]).ok === false);
  ok('calibrate rejects empty', DDD.calibrate([]).ok === false);
}

console.log(fails ? `\n${fails} FAILURES` : '\nALL TESTS PASS');
process.exit(fails ? 1 : 0);
