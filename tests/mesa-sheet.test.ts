// @vitest-environment happy-dom
import { act, createElement } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "../src/core/reduce.ts";
import { projectStateFor } from "../src/core/view.ts";

// The Pixi board is not under test; the phone bar around it is.
vi.mock("../src/client/BoardView.tsx", () => ({ BoardView: () => null }));
vi.mock("../src/client/audio.ts", () => ({ startAmbience: () => {}, stopAmbience: () => {}, sfx: () => {}, isMuted: () => true, setMuted: () => {} }));

const { TableLayout } = await import("../src/client/GameScreen.tsx");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;

const realStyle = globalThis.getComputedStyle.bind(globalThis);
// A browser runs microtasks between the listeners of a real tap, so React has already applied
// a click's update when a later document listener (Radix's outside-press check) runs.
// Script-dispatched events don't, so flush here to get the same order.
const browserLikeFlush = () => flushSync(() => {});

beforeEach(() => {
  // No stylesheet here, so give the sheet the enter/exit animations it has in the browser:
  // Radix then keeps a closing sheet mounted until its animation ends, as on a phone.
  vi.spyOn(globalThis, "getComputedStyle").mockImplementation((el: Element, pseudo?: string | null) => {
    const style = realStyle(el, pseudo);
    const slot = el.getAttribute?.("data-slot");
    if (slot !== "sheet-content" && slot !== "sheet-overlay") return style;
    // Read live, like a real computed style: the name follows data-state.
    const name = () => (el.getAttribute("data-state") === "open" ? "enter" : "exit");
    return new Proxy(style, {
      get: (target, key) => (key === "animationName" ? name() : Reflect.get(target, key)),
    });
  });
  document.addEventListener("click", browserLikeFlush);
  host = document.createElement("div");
  document.body.append(host);
  const state = createGame({
    seed: 3,
    setup: "beginner",
    players: [
      { id: "p1", name: "Ana", color: "#c44536", isBot: false },
      { id: "p2", name: "Bia", color: "#2b6cb0", isBot: true },
      { id: "p3", name: "Caio", color: "#d97706", isBot: true },
    ],
  });
  state.phase = { type: "main" };
  state.turnNumber = 3;
  root = createRoot(host);
  act(() => {
    root.render(
      createElement(TableLayout, {
        view: projectStateFor(state, "p1"),
        onAction: () => {},
        interactive: true,
        onLeave: () => {},
        events: { seq: 0, events: [] },
      }),
    );
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  document.removeEventListener("click", browserLikeFlush);
  act(() => root.unmount());
  host.remove();
  document.body.innerHTML = "";
});

/** A finger tap: touch pointer events, then the compatibility mouse events and the click. */
async function tap(el: Element) {
  const opts = { bubbles: true, cancelable: true, pointerId: 2, pointerType: "touch", button: 0 };
  await act(async () => {
    el.dispatchEvent(new PointerEvent("pointerdown", opts));
    el.dispatchEvent(new PointerEvent("pointerup", opts));
    el.dispatchEvent(new MouseEvent("mousedown", opts));
    el.dispatchEvent(new MouseEvent("mouseup", opts));
    el.dispatchEvent(new MouseEvent("click", opts));
    // Radix registers its outside listeners on the next tick.
    await new Promise((r) => setTimeout(r, 5));
  });
}

function barButton(text: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
  if (!found) throw new Error(`sem botão ${text}`);
  return found;
}

const popoverOpen = () => Boolean(document.querySelector("[data-slot=popover-content]"));
const sheetState = () => document.querySelector("[data-slot=sheet-content]")?.getAttribute("data-state") ?? "none";
const sheetOpen = () => sheetState() === "open";

function closeSheet(): Element {
  const close = [...document.querySelectorAll("[data-slot=sheet-content] button")].find((b) => b.textContent?.includes("Close"));
  if (!close) throw new Error("sem botão de fechar");
  return close;
}

describe("barra do celular", () => {
  it("Mesa abre no primeiro toque depois de fechar Construir pelo botão", async () => {
    await tap(barButton("Construir"));
    expect(popoverOpen()).toBe(true);
    await tap(barButton("Construir"));
    expect(popoverOpen()).toBe(false);
    await tap(barButton("Mesa"));
    expect(sheetOpen()).toBe(true);
  });

  it("Mesa abre no primeiro toque depois de fechar Construir tocando fora", async () => {
    await tap(barButton("Construir"));
    await tap(document.body);
    expect(popoverOpen()).toBe(false);
    await tap(barButton("Mesa"));
    expect(sheetOpen()).toBe(true);
  });

  it("Mesa abre no primeiro toque com Construir ainda aberto", async () => {
    await tap(barButton("Construir"));
    expect(popoverOpen()).toBe(true);
    await tap(barButton("Mesa"));
    expect(popoverOpen()).toBe(false);
    expect(sheetOpen()).toBe(true);
  });

  it("Mesa reabre no primeiro toque enquanto a folha anterior ainda desliza para fora", async () => {
    await tap(barButton("Mesa"));
    expect(sheetOpen()).toBe(true);
    await tap(closeSheet());
    expect(sheetState()).toBe("closed");
    await tap(barButton("Construir"));
    await tap(barButton("Construir"));
    await tap(barButton("Mesa"));
    expect(sheetOpen()).toBe(true);
  });
});
