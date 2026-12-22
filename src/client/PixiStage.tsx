import { useCallback, useState, type ComponentProps } from "react";
import { Application } from "@pixi/react";

/**
 * `<Application>` that always ends up showing the latest children.
 *
 * While Pixi is still starting, @pixi/react draws newer children at once, and
 * then draws the first ones again when `init` ends. On a slow first visit the
 * sprites and the island are ready before Pixi is, so the board went back to
 * its empty first frame and stayed there. One more render after `init` fixes it.
 */
export function PixiStage(props: Omit<ComponentProps<typeof Application>, "onInit" | "ref">) {
  const [, setReady] = useState(false);
  const onInit = useCallback(() => setReady(true), []);
  return <Application {...props} onInit={onInit} />;
}
