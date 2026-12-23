/**
 * Limitador de tentativas em memória (janela deslizante simples), sem
 * dependência externa. Serve para frear força bruta no login e abuso do
 * "esqueci minha senha". Limitação conhecida: o estado é por processo — com
 * várias instâncias cada uma conta separado (ainda freia, só menos rígido).
 */
export class LimitadorTentativas {
  private readonly registros = new Map<string, number[]>();

  constructor(
    private readonly maximo: number,
    private readonly janelaMs: number,
  ) {}

  private recentes(chave: string, agora: number): number[] {
    const lista = (this.registros.get(chave) ?? []).filter((momento) => agora - momento < this.janelaMs);
    if (lista.length) this.registros.set(chave, lista);
    else this.registros.delete(chave);
    return lista;
  }

  /** Já atingiu o máximo de tentativas dentro da janela? */
  bloqueado(chave: string, agora = Date.now()): boolean {
    return this.recentes(chave, agora).length >= this.maximo;
  }

  registrar(chave: string, agora = Date.now()): void {
    const lista = this.recentes(chave, agora);
    lista.push(agora);
    this.registros.set(chave, lista);
    // Faxina oportunista para o mapa não crescer sem limite.
    if (this.registros.size > 10_000) {
      for (const outra of this.registros.keys()) this.recentes(outra, agora);
    }
  }

  limpar(chave: string): void {
    this.registros.delete(chave);
  }
}
