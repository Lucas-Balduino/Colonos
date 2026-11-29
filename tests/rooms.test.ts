import { afterEach, describe, expect, it } from "vitest";
import { WebSocket, WebSocketServer } from "ws";
import type { AddressInfo } from "node:net";
import { createRoomServer, type RoomOptions } from "../src/server/rooms.ts";
import type { ClientMsg, ServerMsg } from "../src/protocol.ts";

type View = Extract<ServerMsg, { type: "view" }>;

const cleanup: Array<() => void> = [];
afterEach(() => {
  while (cleanup.length) cleanup.pop()!();
});

async function startServer(opts: Partial<RoomOptions> = {}) {
  const rooms = createRoomServer({ botDelayMs: 5, autopilotMs: 80, lobbyGraceMs: 80, ...opts });
  const wss = new WebSocketServer({ port: 0 });
  wss.on("connection", (ws) => rooms.attach(ws));
  await new Promise<void>((r) => wss.once("listening", () => r()));
  const port = (wss.address() as AddressInfo).port;
  cleanup.push(() => {
    rooms.close();
    for (const c of wss.clients) c.terminate();
    wss.close();
  });
  return { rooms, url: `ws://127.0.0.1:${port}` };
}

class Client {
  ws: WebSocket;
  msgs: ServerMsg[] = [];
  private waiters: Array<() => void> = [];
  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on("message", (d) => {
      this.msgs.push(JSON.parse(String(d)) as ServerMsg);
      for (const w of this.waiters.splice(0)) w();
    });
    cleanup.push(() => this.ws.terminate());
  }
  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise<void>((r) => this.ws.once("open", () => r()));
  }
  send(msg: ClientMsg) {
    this.ws.send(JSON.stringify(msg));
  }
  async waitFor<T extends ServerMsg>(pred: (m: ServerMsg) => m is T, ms = 3000): Promise<T>;
  async waitFor(pred: (m: ServerMsg) => boolean, ms?: number): Promise<ServerMsg>;
  async waitFor(pred: (m: ServerMsg) => boolean, ms = 3000): Promise<ServerMsg> {
    const deadline = Date.now() + ms;
    for (;;) {
      const hit = [...this.msgs].reverse().find(pred);
      if (hit) return hit;
      const left = deadline - Date.now();
      if (left <= 0) throw new Error(`timeout; last: ${JSON.stringify(this.msgs.at(-1))?.slice(0, 200)}`);
      await new Promise<void>((r) => {
        const t = setTimeout(r, left);
        this.waiters.push(() => {
          clearTimeout(t);
          r();
        });
      });
    }
  }
  lastView(): View | undefined {
    return [...this.msgs].reverse().find((m): m is View => m.type === "view");
  }
  clear() {
    this.msgs = [];
  }
}

const isJoined = (m: ServerMsg): m is Extract<ServerMsg, { type: "joined" }> => m.type === "joined";
const isView = (m: ServerMsg): m is View => m.type === "view";

async function twoPlayerRoom(url: string, bots = 1) {
  const a = new Client(url);
  await a.open();
  a.send({ type: "create", name: "Ana", bots, setup: "beginner" });
  const ja = await a.waitFor(isJoined);
  const b = new Client(url);
  await b.open();
  b.send({ type: "join", code: ja.code, name: "Bia" });
  const jb = await b.waitFor(isJoined);
  return { a, b, ja, jb };
}

describe("salas online", () => {
  it("cria, entra e começa; cada um vê só a própria mão", async () => {
    const { url } = await startServer();
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const va = await a.waitFor(isView);
    const vb = await b.waitFor(isView);
    expect(va.view.players).toHaveLength(3);
    expect(va.view.you).toBe(ja.playerId);
    expect(vb.view.you).toBe(jb.playerId);
    const otherInA = va.view.players.find((p) => p.id === jb.playerId)!;
    expect(otherInA.resources).toBeUndefined();
    expect(va.view.presence?.[jb.playerId]).toBe("online");
  });

  it("recusa jogada em nome de outra pessoa", async () => {
    const { url } = await startServer();
    const { a, b, ja } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    await b.waitFor(isView);
    b.clear();
    b.send({ type: "action", action: { type: "ROLL", playerId: ja.playerId } });
    const err = await b.waitFor((m) => m.type === "error");
    expect(err.type).toBe("error");
  });

  it("quem recarrega volta ao mesmo lugar com o token", async () => {
    const { url } = await startServer({ autopilotMs: 5000 });
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    await b.waitFor(isView);
    b.ws.close();
    await a.waitFor((m) => isView(m) && m.view.presence?.[jb.playerId] === "away");

    const again = new Client(url);
    await again.open();
    again.send({ type: "join", code: ja.code, name: "Bia", token: jb.token });
    const j = await again.waitFor(isJoined);
    expect(j.playerId).toBe(jb.playerId);
    const v = await again.waitFor(isView);
    expect(v.view.you).toBe(jb.playerId);
    await a.waitFor((m) => isView(m) && m.view.presence?.[jb.playerId] === "online");
  });

  it("um bot assume a vez de quem caiu, e devolve quando a pessoa volta", async () => {
    const { url } = await startServer({ autopilotMs: 60 });
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const first = (await a.waitFor(isView)) as View;
    await b.waitFor(isView);
    // The play order is drawn, so the person who plays first among the two
    // drops before placing anything; the other one watches.
    const order = first.view.players.map((p) => p.id);
    const anaFirst = order.indexOf(ja.playerId) < order.indexOf(jb.playerId);
    const [gone, watcher, seat, name] = anaFirst ? [a, b, ja, "Ana"] : [b, a, jb, "Bia"];
    gone.ws.close();
    const later = await watcher.waitFor(
      (m) => isView(m) && m.view.players.find((p) => p.id === seat.playerId)!.settlementCount > 0,
    );
    expect((later as View).view.presence?.[seat.playerId]).toBe("autopilot");
    expect((later as View).view.log.some((l) => l.text.includes(`Um bot joga por ${name}`))).toBe(true);

    const back = new Client(url);
    await back.open();
    back.send({ type: "join", code: seat.code, name, token: seat.token });
    const v = await back.waitFor(isView);
    expect(v.view.presence?.[seat.playerId]).toBe("online");
  });

  it("a mesma mesa aberta em outra aba fecha a antiga", async () => {
    const { url } = await startServer();
    const { a, ja } = await twoPlayerRoom(url);
    const twin = new Client(url);
    await twin.open();
    twin.send({ type: "join", code: ja.code, name: "Ana", token: ja.token });
    await twin.waitFor(isJoined);
    const err = await a.waitFor((m) => m.type === "error");
    expect(err.type === "error" && err.code).toBe("replaced");
  });

  it("sala inexistente avisa para esquecer o lugar salvo", async () => {
    const { url } = await startServer();
    const c = new Client(url);
    await c.open();
    c.send({ type: "join", code: "ZZZZZZ", name: "Ana", token: "x" });
    const err = await c.waitFor((m) => m.type === "error");
    expect(err.type === "error" && err.code).toBe("room-gone");
  });

  it("quem sai do saguão libera o lugar e o anfitrião passa adiante", async () => {
    const { url } = await startServer();
    const { a, b, jb } = await twoPlayerRoom(url, 0);
    a.send({ type: "leave" });
    const lobby = await b.waitFor((m) => m.type === "lobby" && m.players.length === 1);
    expect(lobby.type === "lobby" && lobby.hostId).toBe(jb.playerId);
  });

  it("o anfitrião começa outra partida quando a anterior acaba", async () => {
    const { url, rooms } = await startServer();
    const { a, b, ja } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    await b.waitFor(isView);
    const room = rooms.rooms.get(ja.code)!;
    room.state = { ...room.state!, phase: { type: "gameOver", winner: ja.playerId } };
    b.clear();
    a.send({ type: "start" });
    const v = await b.waitFor((m) => isView(m) && m.view.phase.type === "setupSettlement");
    expect(v.type).toBe("view");
  });
});

describe("relógio da vez", () => {
  // Long enough that every message lands, short enough for a test.
  const fast = { turnMs: 150, quickMs: 150, warnMs: 60, autopilotMs: 5000, staleOfferMs: 100 };

  /** Whoever the table waits on in this view (the shuffle may change who starts). */
  const actor = (v: View) => (v.view.phase.type === "discard" ? v.view.phase.queue[0]! : v.view.currentPlayerId);

  it("quem fica parado recebe aviso e o bot joga aquela vez por ele", async () => {
    const { url } = await startServer({ ...fast, idleStrikes: 5 });
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const first = await a.waitFor((m) => isView(m) && Boolean(m.view.clock));
    const idle = first.view.clock!.playerId;
    expect([ja.playerId, jb.playerId]).toContain(idle);
    expect(idle).toBe(actor(first));
    expect(first.view.clock!.remainingMs).toBeLessThanOrEqual(150);

    const warning = await b.waitFor((m) => m.type === "clockWarning");
    expect(warning.type === "clockWarning" && warning.playerId).toBe(idle);

    const played = await a.waitFor(
      (m) => isView(m) && m.view.players.find((p) => p.id === idle)!.settlementCount > 0,
    );
    expect(played.view.log.some((l) => l.playerId === idle && l.text.includes("acabou. Um bot joga a vez"))).toBe(true);
    // Only that decision: the seat is still a person's.
    expect(played.view.presence?.[idle]).toBe("online");
  });

  it("depois de várias vezes seguidas o bot fica no lugar, e uma jogada da pessoa devolve", async () => {
    const { url } = await startServer({ ...fast, idleStrikes: 3 });
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const gone = await a.waitFor(
      (m) => isView(m) && Object.values(m.view.presence ?? {}).includes("autopilot"),
      5000,
    );
    const awayId = [ja.playerId, jb.playerId].find((id) => gone.view.presence?.[id] === "autopilot")!;
    expect(gone.view.log.some((l) => l.text.includes("parece ausente"))).toBe(true);
    // Nobody else is left waiting on a person: the clock stops for the other one.
    const awayClient = awayId === ja.playerId ? a : b;
    const otherClient = awayId === ja.playerId ? b : a;

    otherClient.clear();
    awayClient.send({ type: "action", action: { type: "END_TURN", playerId: awayId } });
    const back = await otherClient.waitFor((m) => isView(m) && m.view.presence?.[awayId] === "online");
    expect(back.view.log.some((l) => l.playerId === awayId && l.text.includes("voltou à mesa"))).toBe(true);
  });

  it("o botão de voltar também tira o bot do lugar", async () => {
    const { url } = await startServer({ ...fast, idleStrikes: 1 });
    const { a, b, ja } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const gone = await b.waitFor((m) => isView(m) && Object.values(m.view.presence ?? {}).includes("autopilot"));
    const awayId = Object.entries(gone.view.presence!).find(([, p]) => p === "autopilot")![0];
    const awayClient = awayId === ja.playerId ? a : b;
    awayClient.clear();
    awayClient.send({ type: "back" });
    await awayClient.waitFor((m) => isView(m) && m.view.presence?.[awayId] === "online");
  });

  it("jogar antes do tempo reinicia o relógio e não conta como ausência", async () => {
    const { url, rooms } = await startServer({ ...fast, turnMs: 400, warnMs: 0, idleStrikes: 1 });
    const { a, b, ja, jb } = await twoPlayerRoom(url);
    a.send({ type: "start" });
    const first = await a.waitFor((m) => isView(m) && Boolean(m.view.clock));
    const id = first.view.clock!.playerId;
    const client = id === ja.playerId ? a : b;
    // The seat order is shuffled, so a bot may have played first: wait for this
    // player's own view, then drop older views so the next wait sees only new ones.
    const v = await client.waitFor(
      (m) => isView(m) && m.view.legal.some((x) => x.type === "PLACE_SETTLEMENT"),
    );
    const place = (v as View).view.legal.find((x) => x.type === "PLACE_SETTLEMENT")!;
    client.clear();
    client.send({ type: "action", action: place });
    const next = await client.waitFor((m) => isView(m) && m.view.phase.type === "setupRoad");
    expect(next.view.clock?.playerId).toBe(id);
    expect(next.view.presence?.[id]).toBe("online");
    expect(rooms.rooms.get(ja.code)!.seats.find((s) => s.id === id)!.strikes).toBe(0);
    void jb;
  });

  it("com uma pessoa só na mesa não há relógio", async () => {
    const { url } = await startServer({ ...fast });
    const a = new Client(url);
    await a.open();
    a.send({ type: "create", name: "Ana", bots: 2, setup: "beginner" });
    const ja = await a.waitFor(isJoined);
    a.send({ type: "start" });
    await a.waitFor(isView);
    await new Promise((r) => setTimeout(r, 400));
    const v = a.lastView()!;
    expect(v.view.clock).toBeUndefined();
    expect(v.view.log.some((l) => l.text.includes("acabou"))).toBe(false);
    void ja;
  });
});
