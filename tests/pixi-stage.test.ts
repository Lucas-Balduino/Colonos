// @vitest-environment happy-dom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { extend } from "@pixi/react";
import { Application, Container } from "pixi.js";
import { afterEach, expect, it, vi } from "vitest";
import { PixiStage } from "../src/client/PixiStage.tsx";

extend({ Container });
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

afterEach(() => vi.restoreAllMocks());

const tick = () => act(() => new Promise((r) => setTimeout(r, 30)));

it("mostra o desenho mais novo quando o Pixi termina de iniciar por último", async () => {
  let app: Application | undefined;
  let finish = () => {};
  vi.spyOn(Application.prototype, "init").mockImplementation(function (this: Application) {
    app = this;
    return new Promise<void>((r) => (finish = r));
  });
  const root = createRoot(document.createElement("div"));
  const draw = (label: string) => act(() => root.render(createElement(PixiStage, null, createElement("pixiContainer", { label }))));
  const shown = () => app!.stage.children.map((c) => c.label);

  await draw("sem sprites");
  await draw("com a ilha");
  await tick();
  finish();
  await tick();
  expect(shown()).toEqual(["com a ilha"]);
});
