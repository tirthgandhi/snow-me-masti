export function createHealthController(manager) {
  return function getHealth(_req, res) {
    const stats = manager ? manager.getStats() : { activeRooms: 0, players: 0, racingRooms: 0 };
    return res.status(200).json({
      status: "ok",
      service: "snow-me-masti-racing-api",
      activeRooms: stats.activeRooms,
      racingRooms: stats.racingRooms,
      players: stats.players,
      timestamp: new Date().toISOString(),
    });
  };
}

export const getHealth = createHealthController(null);
