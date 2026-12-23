import { Room } from "../models/Room.js";

export async function cleanupExpiredRoomData(now = new Date()) {
  const invitationCleanup = await Room.updateMany(
    { "invites.expiresAt": { $lte: now } },
    { $pull: { invites: { expiresAt: { $lte: now } } } },
  );
  const roomCleanup = await Room.deleteMany({ expiresAt: { $lte: now } });

  return {
    expiredInvitationsRemoved: invitationCleanup.modifiedCount,
    expiredRoomsRemoved: roomCleanup.deletedCount,
  };
}
