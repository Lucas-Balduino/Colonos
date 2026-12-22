// @vitest-environment happy-dom
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

async function lobby(online: string | undefined): Promise<string> {
  vi.resetModules();
  if (online !== undefined) vi.stubEnv("VITE_ONLINE", online);
  const { Lobby } = await import("../src/client/Lobby.tsx");
  return renderToString(createElement(Lobby, { onStart: () => undefined }));
}

afterEach(() => vi.unstubAllEnvs());

describe("saguão sem servidor de salas", () => {
  it("esconde a sala na web e mantém os modos locais", async () => {
    const html = await lobby("0");
    expect(html).not.toContain("Sala na web");
    expect(html).toContain("Sentar à mesa");
    expect(html).toContain("Mesmo computador");
  });

  it("mostra a sala na web por padrão", async () => {
    expect(await lobby(undefined)).toContain("Sala na web");
  });
});
