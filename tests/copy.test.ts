import { describe, expect, it } from "vitest";
import { phaseCopy } from "../src/client/copy.ts";

describe("dica da rolagem", () => {
  const roll = { type: "roll" } as const;

  it("não fala do cavaleiro sem um cavaleiro jogável", () => {
    expect(phaseCopy(roll, true)).toBe("Role os dados.");
    expect(phaseCopy(roll, true, false)).not.toMatch(/cavaleiro/i);
  });

  it("lembra do cavaleiro quando dá para jogá-lo", () => {
    expect(phaseCopy(roll, true, true)).toMatch(/cavaleiro/i);
  });

  it("quem espera não recebe a dica", () => {
    expect(phaseCopy(roll, false, true)).toBe("Esperando a rolagem…");
  });
});
