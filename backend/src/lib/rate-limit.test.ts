import { describe, expect, it } from "vitest";
import { LimitadorTentativas } from "./rate-limit.js";

describe("LimitadorTentativas", () => {
  it("bloqueia ao atingir o máximo dentro da janela e libera depois dela", () => {
    const limitador = new LimitadorTentativas(3, 1000);
    for (let i = 0; i < 3; i++) limitador.registrar("a", 100 + i);
    expect(limitador.bloqueado("a", 500)).toBe(true);
    expect(limitador.bloqueado("outra", 500)).toBe(false);
    expect(limitador.bloqueado("a", 1200)).toBe(false);
  });

  it("limpar zera a contagem (login bem-sucedido)", () => {
    const limitador = new LimitadorTentativas(1, 1000);
    limitador.registrar("a", 0);
    limitador.limpar("a");
    expect(limitador.bloqueado("a", 1)).toBe(false);
  });
});
