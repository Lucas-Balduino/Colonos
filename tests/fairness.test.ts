import { describe, expect, it } from "vitest";
import { createGame, reduce } from "../src/core/reduce.ts";
import { chooseBotAction, leaderId, nextBotAction, staleBotOffer } from "../src/ai/bot.ts";
import { emptyResources } from "../src/core/resources.ts";
import { RESOURCES, type Action, type GameState, type ResourceMap } from "../src/core/types.ts";

const PIP: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };

function bots(seed: number, shuffleOrder = false): GameState {
  return createGame({
    seed,
    setup: "random",
    shuffleOrder,
    players: [0, 1, 2, 3].map((i) => ({ name: `Bot${i}`, color: "", isBot: true })),
  });
}

function step(s: GameState): { state: GameState; action: Action } {
  const action = nextBotAction(s) ?? staleBotOffer(s);
  if (!action) throw new Error(`travou em ${s.phase.type}`);
  const r = reduce(s, action);
  if (!r.ok) throw new Error(`${action.type}: ${r.error.message}`);
  return { state: r.state, action };
}

function vertexPips(s: GameState, vid: string): number {
  return s.board.vertices[vid]!.hexes.reduce((n, hid) => {
    const h = s.board.hexes[hid]!;
    return n + (h.number ? (PIP[h.number] ?? 0) : 0);
  }, 0);
}

const sameMap = (a: ResourceMap, b: ResourceMap) => RESOURCES.every((r) => a[r] === b[r]);

describe("desempate do líder", () => {
  it("com pontos iguais, quem produz mais é o líder, não o assento mais baixo", () => {
    const s = bots(3);
    const spots = Object.keys(s.board.vertices).sort((a, b) => vertexPips(s, a) - vertexPips(s, b));
    const poor = spots.find((v) => vertexPips(s, v) > 0)!;
    const rich = spots.at(-1)!;
    for (const p of s.players) p.settlements = [poor];
    s.players[3]!.settlements = [rich];
    expect(leaderId(s, "p1")).toBe("p4");
    expect(leaderId(s, "p2")).toBe("p4");
  });

  it("em empate total, ninguém é sempre o alvo: vale quem joga logo depois", () => {
    const s = bots(3);
    expect(leaderId(s, "p1")).toBe("p2");
    expect(leaderId(s, "p2")).toBe("p3");
    expect(leaderId(s, "p3")).toBe("p4");
    expect(leaderId(s, "p4")).toBe("p1");
  });

  it("cartas na mão desempatam antes do assento", () => {
    const s = bots(3);
    s.players[2]!.resources.wood = 3;
    expect(leaderId(s, "p1")).toBe("p3");
    expect(leaderId(s, "p4")).toBe("p3");
  });
});

describe("ordem de jogo sorteada", () => {
  it("a semente sorteia a ordem e cada jogador mantém id e cor", () => {
    const fixed = bots(1);
    const firsts = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = bots(seed, true);
      expect(s.players.map((p) => p.id).sort()).toEqual(["p1", "p2", "p3", "p4"]);
      for (const p of s.players) {
        const original = fixed.players.find((o) => o.id === p.id)!;
        expect(p.name).toBe(original.name);
        expect(p.color).toBe(original.color);
      }
      firsts.add(s.players[0]!.id);
    }
    expect(firsts.size).toBe(4);
  });

  it("é determinística e, sem a opção, a ordem é a de entrada", () => {
    expect(bots(9, true).players.map((p) => p.id)).toEqual(bots(9, true).players.map((p) => p.id));
    expect(bots(9).players.map((p) => p.id)).toEqual(["p1", "p2", "p3", "p4"]);
  });
});

describe("ofertas dos bots", () => {
  it("uma oferta recusada não volta igual no mesmo turno", () => {
    let checked = 0;
    for (const seed of [2, 4, 6]) {
      let s = bots(seed, true);
      for (let i = 0; i < 20000 && s.phase.type !== "gameOver"; i++) {
        const next = nextBotAction(s) ?? staleBotOffer(s);
        if (next?.type === "OFFER_TRADE") {
          const repeat = (s.turnOffers ?? []).some((o) => sameMap(o.give, next.give) && sameMap(o.want, next.want));
          expect(repeat).toBe(false);
          checked++;
        }
        s = step(s).state;
      }
    }
    expect(checked).toBeGreaterThan(20);
  });

  it("depois de todos recusarem, muda a oferta ou para de oferecer", () => {
    let s = bots(8, true);
    let offer: Extract<Action, { type: "OFFER_TRADE" }> | null = null;
    for (let i = 0; i < 20000 && !offer; i++) {
      const next = step(s);
      if (next.action.type === "OFFER_TRADE" && next.state.tradeOffers.length > 0) offer = next.action;
      s = next.state;
    }
    expect(offer).not.toBeNull();
    const open = s.tradeOffers[0]!;
    for (const p of s.players) {
      if (open.responses[p.id] !== "pending") continue;
      const r = reduce(s, { type: "REJECT_TRADE", playerId: p.id, offerId: open.id });
      if (!r.ok) throw new Error(r.error.message);
      s = r.state;
    }
    expect(s.tradeOffers).toHaveLength(0);
    const after = chooseBotAction(s, offer!.playerId);
    if (after?.type === "OFFER_TRADE") {
      expect(sameMap(after.give, offer!.give) && sameMap(after.want, offer!.want)).toBe(false);
    }
  });
});

describe("monopólio", () => {
  it("decide só com informação pública: mãos rivais trocadas, mesma escolha", () => {
    let s = bots(12);
    while (!(s.phase.type === "main" && s.tradeOffers.length === 0 && s.turnNumber >= 2)) s = step(s).state;
    const me = s.players[s.currentPlayerIndex]!;
    me.devCards = [{ type: "monopoly", playable: true }];
    me.resources = emptyResources();
    s.playedDevThisTurn = false;
    const rival = s.players.find((p) => p.id !== me.id)!;
    const variant = (r: "ore" | "wheat") => {
      const copy = structuredClone(s);
      const other = copy.players.find((p) => p.id === rival.id)!;
      other.resources = emptyResources();
      other.resources[r] = 6;
      return chooseBotAction(copy, me.id);
    };
    expect(variant("ore")).toEqual(variant("wheat"));
  });
});
