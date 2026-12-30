import { describe, expect, test } from "bun:test";
import { anchorStatement, isSameClaim } from "@/features/consistency/claim";

describe("isSameClaim", () => {
  test.each([
    ["Užrašai sinchronizuojami per serverį.", "užrašai yra sinchronizuojami naudojant serverį"],
    ["Rezervacija galioja 30 minučių.", "Rezervacijos galiojimas – 30 min., rezervacija galioja"],
    ["Notes sync through a server", "Notes are synced via the server"],
    ["Užrašai niekada nepalieka įrenginio.", "Užrašai nepalieka įrenginio"],
  ])("„%s“ and „%s“ are one claim", (a, b) => {
    expect(isSameClaim(a, b)).toBeTrue();
    expect(isSameClaim(b, a)).toBeTrue();
  });

  test.each([
    ["Užrašai sinchronizuojami per serverį.", "Užrašai nesinchronizuojami per serverį."],
    ["Rezervacija galioja 30 minučių.", "Rezervacija galioja 60 minučių."],
    ["Kaina < 5", "Kaina > 5"],
    ["Užrašai sinchronizuojami per serverį.", "Serveris užrašus saugo amžinai."],
    ["Programėlė nemokama", "Programėlė mokama"],
    ["", "Užrašai"],
  ])("„%s“ and „%s“ are two claims", (a, b) => {
    expect(isSameClaim(a, b)).toBeFalse();
  });
});

describe("anchorStatement", () => {
  const decision =
    "- Duomenys lieka įrenginyje.\n- Kopija kuriama kas 1.5 val. Ją mato tik savininkas.";
  test.each([
    ["kopija kuriama", "Kopija kuriama kas 1.5 val."],
    ["Savininkas vienas mato kopiją", "Ją mato tik savininkas."],
    ["Visai kitas dalykas", "Visai kitas dalykas"],
  ])("finds the sentence of „%s“", (quote, sentence) => {
    expect(anchorStatement(quote, decision)).toBe(sentence);
  });
  test("a decision of one sentence stands for each quote of it", () => {
    expect(anchorStatement("bet kas", "Duomenys lieka įrenginyje.")).toBe(
      "Duomenys lieka įrenginyje.",
    );
  });
});
