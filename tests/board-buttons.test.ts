// @vitest-environment happy-dom
import { createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "../src/core/reduce.ts";
import { projectStateFor } from "../src/core/view.ts";

// The board itself is Pixi; only the DOM around it matters here.
vi.mock("@pixi/react", () => ({ Application: () => null, extend: () => {}, useTick: () => {} }));
vi.mock("../src/client/preload.ts", () => ({ preloadSprites: () => new Promise(() => {}) }));
vi.mock("../src/client/useIslandArt.ts", () => ({ useIslandArt: () => ({ art: null, progress: 0 }) }));

const { BoardView } = await import("../src/client/BoardView.tsx");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
let captor: Element | null = null;

beforeEach(() => {
  localStorage.setItem("colonos-mute", "1");
  captor = null;
  // happy-dom has no pointer capture; record it so a press can be retargeted like a browser does.
  Element.prototype.setPointerCapture = function (this: Element) {
    captor = this;
  };
  Element.prototype.releasePointerCapture = () => {};
  Element.prototype.hasPointerCapture = () => false;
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
  root = createRoot(host);
  act(() => {
    root.render(
      createElement(BoardView, {
        view: projectStateFor(state, "p1"),
        onAction: () => {},
        interactive: true,
        events: { seq: 0, events: [] },
      }),
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

/** A press as the browser delivers it: once something captures the pointer, the click goes to it. */
function press(el: Element): Element {
  let landed: Element | null = null;
  const seen = (e: Event) => {
    landed = e.target as Element;
  };
  document.addEventListener("click", seen, true);
  act(() => {
    el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, pointerType: "touch", button: 0 }));
    const target = captor ?? el;
    target.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1, pointerType: "touch", button: 0 }));
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
  });
  document.removeEventListener("click", seen, true);
  return landed!;
}

function button(label: RegExp): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find((b) => label.test(b.getAttribute("aria-label") ?? ""));
  if (!found) throw new Error(`sem botão ${label}`);
  return found;
}

describe("botões sobre o tabuleiro", () => {
  it("zoom, centralizar e som recebem o próprio clique", () => {
    for (const label of [/^\+$/, /^−$/, /Centralizar/, /som/]) {
      const b = button(label);
      expect(press(b)).toBe(b);
      expect(captor).toBeNull();
    }
  });

  it("o botão de som alterna", () => {
    expect(button(/som/).getAttribute("aria-label")).toBe("Ligar som");
    press(button(/som/));
    expect(button(/som/).getAttribute("aria-label")).toBe("Desligar som");
    press(button(/som/));
    expect(button(/som/).getAttribute("aria-label")).toBe("Ligar som");
  });

  it("o tabuleiro ainda captura o toque fora dos botões", () => {
    const board = host.firstElementChild!;
    press(board);
    expect(captor).toBe(board);
  });
});
