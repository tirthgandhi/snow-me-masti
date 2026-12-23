import { createHash, randomBytes } from "node:crypto";
import { GAME_CONSTANTS } from "@snow-me-masti/shared/constants";
import { Room } from "../models/Room.js";
import { Route } from "../models/Route.js";
import { User } from "../models/User.js";
import { createRoomSchema, updateRoomSettingsSchema } from "../validators/database-schemas.js";
import { toObjectId } from "../utils/object-id.js";
import { AppError } from "../utils/app-error.js";

const ROOM_INVITE_TTL_MS = 60 * 60 * 1000;
const MAX_STORED_INVITES = 10;

function isRoomCodeDuplicate(error) {
  return error?.code === 11000 && error?.keyPattern?.roomCode === 1;
}

export async function createRoom(hostIdValue, input) {
  const hostId = toObjectId(hostIdValue, "hostId");
  const settings = createRoomSchema.parse(input);
  const activeHost = await User.exists({ _id: hostId, accountStatus: "active" });
  if (!activeHost) {
    throw new AppError("Active host account not found.", 404, "USER_NOT_FOUND");
  }

  const route = await Route.findOne({
    _id: toObjectId(settings.selectedRoute, "selectedRoute"),
    isActive: true,
  }).select("_id difficulty");

  if (!route) {
    throw new AppError("Selected route is unavailable.", 404, "ROUTE_NOT_FOUND");
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await Room.create({
        ...settings,
        roomCode: randomBytes(6).toString("hex").toUpperCase(),
        hostId,
        memberIds: [hostId],
        currentPlayers: 1,
        difficulty: route.difficulty,
      });
    } catch (error) {
      if (!isRoomCodeDuplicate(error) || attempt === 2) {
        throw error;
      }
    }
  }

  throw new AppError("Could not allocate a unique room code.", 503, "ROOM_CODE_UNAVAILABLE");
}

export async function joinWaitingRoom(roomIdValue, userIdValue, inviteToken) {
  const roomId = toObjectId(roomIdValue, "roomId");
  const userId = toObjectId(userIdValue, "userId");
  const activeUser = await User.exists({ _id: userId, accountStatus: "active" });
  if (!activeUser) {
    throw new AppError("Active user account not found.", 404, "USER_NOT_FOUND");
  }
  if (inviteToken !== undefined
    && (typeof inviteToken !== "string" || inviteToken.length < 32 || inviteToken.length > 128)) {
    throw new AppError("Invite token is invalid.", 400, "INVALID_INVITE");
  }

  const now = new Date();
  const inviteHash = inviteToken
    ? createHash("sha256").update(inviteToken).digest("hex")
    : null;
  const update = {
    $addToSet: { memberIds: userId },
    $inc: { currentPlayers: 1 },
  };
  const options = { returnDocument: "after", runValidators: true };

  if (inviteHash) {
    update.$inc["invites.$[invite].usesRemaining"] = -1;
    options.arrayFilters = [{
      "invite.tokenHash": inviteHash,
      "invite.expiresAt": { $gt: now },
      "invite.usesRemaining": { $gt: 0 },
    }];
  }

  const room = await Room.findOneAndUpdate(
    {
      _id: roomId,
      status: "waiting",
      memberIds: { $ne: userId },
      $or: [
        { privacy: "public" },
        ...(inviteHash
          ? [{
              privacy: "private",
              invites: {
                $elemMatch: {
                  tokenHash: inviteHash,
                  expiresAt: { $gt: now },
                  usesRemaining: { $gt: 0 },
                },
              },
            }]
          : []),
      ],
      $expr: {
        $and: [
          { $lt: ["$currentPlayers", "$maxPlayers"] },
          { $lt: [{ $size: { $ifNull: ["$memberIds", []] } }, "$maxPlayers"] },
          { $lt: ["$currentPlayers", GAME_CONSTANTS.MAX_PLAYERS_PER_ROOM] },
        ],
      },
    },
    update,
    options,
  ).lean();

  if (room) return { room, alreadyMember: false };

  const existingRoom = await Room.findById(roomId).lean();
  if (existingRoom?.memberIds.some((memberId) => memberId.equals(userId))) {
    return { room: existingRoom, alreadyMember: true };
  }

  throw new AppError("Room is full or no longer accepting players.", 409, "ROOM_NOT_JOINABLE");
}

export async function updateRoomAsHost(roomIdValue, hostIdValue, input) {
  const roomId = toObjectId(roomIdValue, "roomId");
  const hostId = toObjectId(hostIdValue, "hostId");
  const settings = updateRoomSettingsSchema.parse(input);
  const update = { ...settings };

  if (settings.selectedRoute) {
    const route = await Route.findOne({
      _id: toObjectId(settings.selectedRoute, "selectedRoute"),
      isActive: true,
    }).select("_id difficulty");
    if (!route) {
      throw new AppError("Selected route is unavailable.", 404, "ROUTE_NOT_FOUND");
    }
    update.selectedRoute = route._id;
    update.difficulty = route.difficulty;
  }

  const room = await Room.findOneAndUpdate(
    {
      _id: roomId,
      hostId,
      status: "waiting",
      ...(settings.maxPlayers === undefined
        ? {}
        : { $expr: { $gte: [settings.maxPlayers, "$currentPlayers"] } }),
    },
    { $set: update },
    { returnDocument: "after", runValidators: true },
  );

  if (!room) {
    throw new AppError(
      "Room not found, host permission denied, or player limit is below current occupancy.",
      409,
      "ROOM_SETTINGS_CONFLICT",
    );
  }

  return room;
}

export async function createRoomInvite(roomIdValue, hostIdValue) {
  const roomId = toObjectId(roomIdValue, "roomId");
  const hostId = toObjectId(hostIdValue, "hostId");
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const now = new Date();

  const room = await Room.findOneAndUpdate(
    { _id: roomId, hostId, status: "waiting" },
    {
      $push: {
        invites: {
          $each: [{
            tokenHash,
            createdBy: hostId,
            createdAt: now,
            expiresAt: new Date(now.getTime() + ROOM_INVITE_TTL_MS),
            usesRemaining: 10,
          }],
          $slice: -MAX_STORED_INVITES,
        },
      },
    },
    { returnDocument: "after", runValidators: true },
  ).select("_id roomCode");

  if (!room) {
    throw new AppError("Room not found or host permission denied.", 403, "ROOM_HOST_REQUIRED");
  }

  return { roomId: room._id, roomCode: room.roomCode, inviteToken: token };
}
