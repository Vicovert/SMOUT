// 9.21 (web) : réparation des mots du jour comptés deux fois le même jour (ami qui a joué avant et après la création de son compte).
const puppeteer = require("puppeteer-core");
const SITE = process.env.SMOUT_SITE || "http://127.0.0.1:8000/?test=1&fb=http://127.0.0.1:9000/";
const res = []; const ok = (n, c, i = "") => { res.push(!!c); console.log((c ? "OK    " : "ÉCHEC ") + n + (i && !c ? "  — " + i : "")); };
(async () => {
  const b = await puppeteer.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", headless: "new", args: ["--no-sandbox"] });
  const p = await b.newPage(); const err = []; p.on("pageerror", e => err.push(e.message));
  await p.goto(SITE, { waitUntil: "networkidle0" });
  const jour = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  // hier gagné en 3, avant-hier gagné en 4, aujourd'hui : 1re partie perdue puis 2e partie gagnée en 2 (doublon)
  const r = await p.evaluate(j => {
    const h = [{ d: j[0], g: "mdj", m: "B", v: true, e: 2, s: 0, x: "" }, { d: j[0], g: "mdj", m: "B", v: false, e: 6, s: 0, x: "" }, { d: j[1], g: "mdj", m: "A", v: true, e: 3, s: 0, x: "" }, { d: j[2], g: "mdj", m: "Z", v: true, e: 4, s: 0, x: "" }, { d: j[0], g: "solo", m: "S", v: true, e: 3, s: 500, x: "" }];
    majConfig({ stats: { mdj: { parties: 4, victoires: 3, repartition: { 2: 1, 3: 1, 4: 1 }, serie: 1, meilleure_serie: 3, meilleur_score: 0 }, solo: { parties: 1, victoires: 1, repartition: { 3: 1 }, serie: 1, meilleure_serie: 1, meilleur_score: 500 }, historique: h }, mdj_serie: 1, mdj_dernier_gagne: j[0] });
    const n = reparerDoublonsMdj(), st = lireStats(), c = lireConfig();
    return { n, parties: st.mdj.parties, vic: st.mdj.victoires, rep: st.mdj.repartition, serie: st.mdj.serie, hist: st.historique.length, mdjSerie: c.mdj_serie, der: c.mdj_dernier_gagne, solo: st.solo.parties, n2: reparerDoublonsMdj() };
  }, [jour(0), jour(1), jour(2)]);
  ok("un doublon retiré", r.n === 1, JSON.stringify(r));
  ok("la 1re partie du jour (la défaite) est gardée, la 2e (victoire) est retirée : 3 parties, 2 victoires", r.parties === 3 && r.vic === 2, JSON.stringify(r));
  ok("répartition : la victoire en doublon est retirée", !r.rep[2] && r.rep[3] === 1 && r.rep[4] === 1, JSON.stringify(r.rep));
  ok("le solo n'est pas touché", r.solo === 1 && r.hist === 4);
  ok("série du jour recalculée : hier et avant-hier gagnés = 2, dernier gagné = hier", r.mdjSerie === 2 && r.der === jour(1), JSON.stringify([r.mdjSerie, r.der]));
  ok("réparation unique : deuxième passage sans effet", r.n2 === 0);
  ok("aucune erreur JavaScript", !err.length, err.join("|"));
  console.log(`${res.filter(Boolean).length}/${res.length} conformes`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1);
})().catch(e => { console.log("EXCEPTION", e); process.exit(1); });
