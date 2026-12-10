import process from "node:process";

import jwt from "jsonwebtoken";
import { Server } from "socket.io";

import { db } from "./db.js";

let io = null;

const driverSockets = new Map();
const disconnectTimers = new Map();

const DISCONNECT_GRACE_MS = 5000;

// ==========================================
// EMIT HOSPITAL STATUS
// ==========================================

export function emitToHospital(id_hopital, event, data) {
  if (!io) {
    console.error("Socket.IO has not been initialized.");
    return;
  }

  io.to(`hospital:${id_hopital}`).emit(event, data);
}

// ==========================================
// EMIT TO AMBULANCE
// ==========================================

export function emitToAmbulance(id_ambulance, event, data) {
  if (!io) {
    console.error("Socket.IO has not been initialized.");
    return;
  }

  io.to(`ambulance:${id_ambulance}`).emit(event, data);
}

// ==========================================
// UPDATE AMBULANCE STATUS
// ==========================================

async function updateAmbulanceStatus(
  id_ambulance,
  id_hopital,
  statut_connexion,
) {
  const [result] = await db.execute(
    `UPDATE ambulance
     SET statut_connexion = ?
     WHERE id_ambulance = ?
       AND id_hopital = ?
       AND statut_connexion <> ?`,
    [statut_connexion, id_ambulance, id_hopital, statut_connexion],
  );

  // Always notify the hospital, even if MySQL
  // already had the requested status.
  emitToHospital(id_hopital, "ambulance:status", {
    id_ambulance,
    statut_connexion,
  });

  return result;
}

// ==========================================
// HANDLE DRIVER DISCONNECTION
// ==========================================

function scheduleDriverOffline(id_ambulance, id_hopital) {
  const existingTimer = disconnectTimers.get(id_ambulance);

  if (existingTimer) {
    clearTimeout(existingTimer);
  }

  const timer = setTimeout(async () => {
    disconnectTimers.delete(id_ambulance);

    // A new socket connection may have arrived.
    const activeSockets = driverSockets.get(id_ambulance);

    if (activeSockets?.size > 0) {
      return;
    }

    try {
      await updateAmbulanceStatus(id_ambulance, id_hopital, "HORS_LIGNE");

      // Protect against a reconnection occurring while
      // the database update was being processed.
      const reconnectedSockets = driverSockets.get(id_ambulance);

      if (reconnectedSockets?.size > 0) {
        await updateAmbulanceStatus(id_ambulance, id_hopital, "EN_LIGNE");
      }
    } catch (error) {
      console.error("Unable to update ambulance disconnection:", error);
    }
  }, DISCONNECT_GRACE_MS);

  disconnectTimers.set(id_ambulance, timer);
}

// ==========================================
// INITIALIZE SOCKET.IO
// ==========================================

export function initializeSocket(httpServer) {
  io = new Server(httpServer, {
    cors: {
      origin: "http://localhost:5173",
      methods: ["GET", "POST"],
    },
  });

  // ==========================================
  // AUTHENTICATE SOCKET CONNECTION
  // ==========================================

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;

    if (typeof token !== "string" || !process.env.JWT_SECRET) {
      return next(new Error("Authentication required."));
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      const id_hopital = Number(decoded.id_hopital);

      if (!Number.isSafeInteger(id_hopital) || id_hopital <= 0) {
        return next(new Error("Invalid hospital identifier."));
      }

      if (decoded.role === "hospital") {
        socket.data.auth = decoded;
        return next();
      }

      if (decoded.role === "driver") {
        const id_chauffeur = Number(decoded.id_chauffeur);
        const id_ambulance = Number(decoded.id_ambulance);

        if (
          !Number.isSafeInteger(id_chauffeur) ||
          id_chauffeur <= 0 ||
          !Number.isSafeInteger(id_ambulance) ||
          id_ambulance <= 0
        ) {
          return next(new Error("Invalid driver session."));
        }

        socket.data.auth = decoded;
        return next();
      }

      return next(new Error("Unauthorized socket connection."));
    } catch {
      return next(new Error("Invalid or expired authentication token."));
    }
  });

  // ==========================================
  // HANDLE CONNECTION
  // ==========================================

  io.on("connection", async (socket) => {
    const auth = socket.data.auth;

    // HOSPITAL CONNECTION

    if (auth.role === "hospital") {
      socket.join(`hospital:${auth.id_hopital}`);

      return;
    }

    // DRIVER CONNECTION

    const id_ambulance = Number(auth.id_ambulance);
    const id_hopital = Number(auth.id_hopital);

    socket.join(`ambulance:${id_ambulance}`);

    // Cancel a pending offline update after reconnection.

    const existingTimer = disconnectTimers.get(id_ambulance);

    if (existingTimer) {
      clearTimeout(existingTimer);
      disconnectTimers.delete(id_ambulance);
    }

    // Track active connections for this ambulance.

    let activeSockets = driverSockets.get(id_ambulance);

    if (!activeSockets) {
      activeSockets = new Set();
      driverSockets.set(id_ambulance, activeSockets);
    }

    activeSockets.add(socket.id);

    // Handle socket disconnection.

    socket.on("disconnect", () => {
      const sockets = driverSockets.get(id_ambulance);

      if (!sockets) return;

      sockets.delete(socket.id);

      // Another tab or connection is still active.

      if (sockets.size > 0) return;

      driverSockets.delete(id_ambulance);

      scheduleDriverOffline(id_ambulance, id_hopital);
    });

    // Restore online status if necessary.

    try {
      await updateAmbulanceStatus(id_ambulance, id_hopital, "EN_LIGNE");
    } catch (error) {
      console.error("Unable to restore ambulance connection:", error);
    }
  });

  return io;
}
