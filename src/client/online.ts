/** Web rooms need the room server. A static host (Vercel, see `vercel.json`) builds with `VITE_ONLINE=0` to hide them. */
export const ONLINE = import.meta.env.VITE_ONLINE !== "0";
