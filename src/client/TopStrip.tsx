import type { PublicView } from "../core/types.ts";
import { diceSprite } from "./assets.ts";

/**
 * The phone's always-on scoreboard: whose turn it is, the last roll and every
 * player's points. Everything else lives in the "Mesa" sheet.
 */
export function TopStrip({ view }: { view: PublicView }) {
  const over = view.phase.type === "gameOver";
  const current = view.players.find((p) => p.id === view.currentPlayerId);
  const yours = Boolean(current?.isYou) && !over;
  const winner = view.players.find((p) => p.id === view.winnerId);
  const label = over
    ? winner?.isYou
      ? "Você venceu!"
      : `${winner?.name ?? "Alguém"} venceu`
    : yours
      ? "Sua vez"
      : `Vez de ${current?.name ?? "outro"}`;
  const total = view.dice ? view.dice[0] + view.dice[1] : null;
  return (
    <div data-top-strip className="wood-panel relative z-20 mx-1 mt-1 mb-2 flex h-10 shrink-0 items-center gap-1.5 px-2 md:hidden">
      <p
        className={`min-w-0 shrink truncate px-1.5 text-xs leading-tight ${yours ? "gold-ribbon font-semibold" : "text-parchment"}`}
        style={yours || !current ? undefined : { color: lighten(current.color) }}
      >
        {label}
      </p>
      {view.dice && total !== null ? (
        <span className="flex shrink-0 items-center gap-0.5" aria-label={`Último dado: ${total}`}>
          <img src={diceSprite(view.dice[0])} alt="" className="pixelated h-[21px] w-[18px]" />
          <img src={diceSprite(view.dice[1])} alt="" className="pixelated h-[21px] w-[18px]" />
          <span className={`w-5 text-center text-sm leading-none ${total === 7 ? "text-[#e05a4a]" : "text-gold"}`}>{total}</span>
        </span>
      ) : null}
      <ul className="ml-auto flex shrink-0 items-center gap-1" aria-label="Pontos">
        {view.players.map((p) => {
          const turn = p.id === view.currentPlayerId && !over;
          return (
            <li
              key={p.id}
              className="flex h-7 items-center gap-1 border-2 px-1"
              style={{ borderColor: turn ? "#d4a017" : "#1a1520", background: "#1a152099" }}
              aria-label={`${p.isYou ? "Você" : p.name}: ${p.publicVp} pontos${p.hiddenVp ? ` mais ${p.hiddenVp} escondidos` : ""}`}
            >
              <span className="size-3 shrink-0 border border-[#1a1520]" style={{ background: p.color }} />
              <span className="text-gold text-sm leading-none">
                {p.publicVp}
                {p.hiddenVp ? <span className="ml-px text-[10px]">+{p.hiddenVp}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Dark faction colors are hard to read on wood; lift them a little. */
function lighten(color: string): string {
  return color === "#e8e0d0" ? "#f4e8c8" : `color-mix(in srgb, ${color} 75%, white)`;
}
