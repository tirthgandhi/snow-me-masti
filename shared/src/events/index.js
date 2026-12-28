export const SOCKET_EVENTS = Object.freeze({
  CONNECTION: "connection",
  DISCONNECT: "disconnect",

  ROOM_CREATE: "room:create",
  ROOM_JOIN: "room:join",
  ROOM_REJOIN: "room:rejoin",
  ROOM_LEAVE: "room:leave",
  ROOM_SETTINGS: "room:settings",
  ROOM_STATE: "room:state",
  ROOM_CLOSED: "room:closed",

  PLAYER_READY: "player:ready",
  PLAYER_SKATER: "player:skater",
  PLAYER_SLED: "player:sled",
  PLAYER_KICK: "player:kick",
  PLAYER_KICKED: "player:kicked",

  RACE_START: "race:start",
  RACE_INPUT: "race:input",
  PRACTICE_END: "practice:end",

  ERROR: "error",
});
