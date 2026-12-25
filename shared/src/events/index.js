export const SOCKET_EVENTS = Object.freeze({
  CONNECTION: "connection",
  DISCONNECT: "disconnect",

  ROOM_CREATE: "room:create",
  ROOM_JOIN: "room:join",
  ROOM_REJOIN: "room:rejoin",
  ROOM_LEAVE: "room:leave",
  ROOM_STATE: "room:state",

  PLAYER_READY: "player:ready",
  ANSWERS_UPDATE: "answers:update",
  PLAYER_DONE: "player:done",

  GAME_SETTINGS: "game:settings",
  GAME_START: "game:start",
  REVIEW_OVERRIDE: "review:override",
  GAME_NEXT_ROUND: "game:next-round",
  GAME_TO_LOBBY: "game:to-lobby",

  ERROR: "error",
});
