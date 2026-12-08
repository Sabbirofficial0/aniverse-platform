// External players need scripts, their own origin/storage, and presentation APIs.
// Do not grant popups, popup escape, downloads, or top-level navigation: those
// capabilities let provider advertising leave the embedded player.
export const PLAYER_SANDBOX = "allow-scripts allow-same-origin allow-presentation";