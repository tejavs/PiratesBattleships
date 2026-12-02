// Shared by the game client (src/net/Net.js) and the room server (server/rooms.js).
// Bump PROTOCOL whenever a change means old and new builds can't play together
// (message formats, ship ids, damage rules...). Old clients are then asked to reload.
export const PROTOCOL = 10;
