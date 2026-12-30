/** The idea of the token benchmark: ten long decisions, terms, and one planted contradiction. */
export const TITLE = "Laiko rezervacija";
export const MODEL = "gemini-3.8-flash";
/** The thoughts of the logged question call, whose request had no limit. */
export const UNCAPPED_THOUGHTS = 6985;
/** Stands in for the opaque state that Gemini adds to an answer. */
export const SIGNATURE = "BenchmarkSignature".repeat(40);

export const CONTRADICTION = {
  statementA: "Rezervuoti galima be paskyros",
  statementB: "Rezervuoja tik registruoti nariai",
};
export const DESCRIPTION = `Klientai rezervuoja laiką internetu ir mato laisvas dienas. ${CONTRADICTION.statementA}. Administratorius tvarko kalendorių ir paslaugas, o klientas gauna priminimą.`;

const topic = (title: string, rule: string, edge: string) => ({
  title,
  rule,
  edge,
  body: `Nuo atsakymo priklauso rezervacijos eiga ir administratoriaus darbas.\n\n- Griežta taisyklė visiems klientams\n- Švelnesnė taisyklė nuolatiniams klientams\n- Taisyklę kiekvienai paslaugai nustato administratorius\n\nRekomenduoju pirmą variantą, nes jį lengva paaiškinti.`,
  decision: `${rule}. Taisyklė vienoda visoms paslaugoms ir visiems klientams, todėl ją lengva parodyti dar prieš patvirtinant laiką. Klientas ją mato rezervacijos lange, patvirtinimo laiške ir savo rezervacijų sąraše. Administratorius gali padaryti išimtį ranka, o sistema įrašo, kas ir kada ją padarė. ${edge}.`,
});

export const TOPICS = [
  topic(
    "Kas gali rezervuoti laiką?",
    CONTRADICTION.statementB,
    "Užblokuotas narys mato kalendorių, bet negali rezervuoti",
  ),
  topic(
    "Kiek laiko galioja rezervacija?",
    "Nepatvirtinta rezervacija galioja 30 minučių",
    "Pasibaigus laikui vieta atlaisvinama be laiško",
  ),
  topic(
    "Kada galima atšaukti?",
    "Atšaukti galima likus bent valandai",
    "Vėliau atšaukia tik administratorius",
  ),
  topic(
    "Kaip priminti apie vizitą?",
    "Likus dienai siunčiamas el. laiškas",
    "Rezervavus tą pačią dieną priminimas nesiunčiamas",
  ),
  topic(
    "Ką daryti, jei klientas vėluoja?",
    "Vėluojant 15 minučių vieta atlaisvinama",
    "Paskutinis dienos laikas laikomas iki galo",
  ),
  topic(
    "Kaip elgtis sutapus laikams?",
    "Sutapus laikams laimi pirma patvirtinta rezervacija",
    "Antras klientas mato tris artimiausius laikus",
  ),
  topic(
    "Kokią laiko juostą rodyti?",
    "Laikas rodomas pagal Vilniaus laiko juostą",
    "Keičiant vasaros laiką dvigubos valandos nerodomos",
  ),
  topic(
    "Kas mato klientų vardus?",
    "Vardus mato tik administratorius",
    "Ištrynus paskyrą vardas pakeičiamas numeriu",
  ),
  topic(
    "Ar leidžiama perkelti laiką?",
    "Laiką perkelti galima vieną kartą",
    "Perkeltos rezervacijos atšaukti nebegalima",
  ),
  topic(
    "Ką rodyti, kai nėra vietų?",
    "Nesant vietų rodoma artimiausia laisva diena",
    `Jei jos nėra 60 dienų, siūlomas laukimo sąrašas. ${CONTRADICTION.statementA}`,
  ),
];

/** One new term for each question, as the model suggests them. */
export const termOf = (index: number) => ({
  term: [
    "Narys",
    "Laikina rezervacija",
    "Atšaukimas",
    "Priminimas",
    "Vėlavimas",
    "Sutapimas",
    "Vietos laikas",
    "Kliento vardas",
    "Perkėlimas",
    "Laukimo sąrašas",
  ][index]!,
  definition: `Rezervacijos sąvoka numeris ${index + 1}, kuri vienodai vartojama kalendoriuje, laiškuose ir administratoriaus lange`,
});

export const PRECISE_DESCRIPTION = `## Rezervacija\n\n${TOPICS.map(({ rule, edge }) => `- ${rule}. ${edge}.`).join("\n")}`;
