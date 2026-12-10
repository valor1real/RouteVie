import "dotenv/config";

import process from "node:process";

import express from "express";
import cors from "cors";

import { db } from "./config/db.js";

import { createServer } from "node:http";
import { initializeSocket } from "./config/socket.js";

import authRoutes from "./routes/authRoutes.js";
import ambulanceRoutes from "./routes/ambulanceRoutes.js";
import missionRoutes, { nodeRedMissionRoutes } from "./routes/missionRoutes.js";
import chauffeurRoutes from "./routes/chauffeurRoutes.js";
import driverMissionRoutes from "./routes/driverMissionRoutes.js";
import hospitalRoutes from "./routes/hospitalRoutes.js";
import feuTricoloreRoutes from "./routes/feuTricoloreRoutes.js";
import carrefourRoutes from "./routes/carrefourRoutes.js";

import { authenticateToken, requireRole } from "./middleware/authMiddleware.js";

// ==========================================
// INITIALIZE EXPRESS
// ==========================================

const app = express();

const PORT = Number(process.env.PORT || 3000);

// ==========================================
// MIDDLEWARE
// ==========================================

app.use(
  cors({
    origin: "http://localhost:5173",

    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],

    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);

app.use(express.json({ limit: "1mb" }));

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "success",

    message: "RouteVie API is running.",
  });
});

// ==========================================
// PUBLIC AUTHENTICATION ROUTES
// ==========================================

app.use("/api/auth", authRoutes);

// ==========================================
// PROTECTED HOSPITAL SETTINGS
// ==========================================

app.use(
  "/api/hospital",
  authenticateToken,
  requireRole("hospital"),
  hospitalRoutes,
);

// ==========================================
// PROTECTED DRIVER MISSION ROUTES
// ==========================================

app.use(
  "/api/driver/missions",
  authenticateToken,
  requireRole("driver"),
  driverMissionRoutes,
);

// ==========================================
// PROTECTED HOSPITAL ROUTES
// ==========================================

app.use(
  "/api/ambulances",
  authenticateToken,
  requireRole("hospital"),
  ambulanceRoutes,
);

app.use(
  "/api/missions",
  authenticateToken,
  requireRole("hospital"),
  missionRoutes,
);

app.use(
  "/api/chauffeurs",
  authenticateToken,
  requireRole("hospital"),
  chauffeurRoutes,
);

app.use("/api/feux-tricolores", feuTricoloreRoutes);
app.use("/api/carrefours", carrefourRoutes);

// ==========================================
// NODE-RED MISSION ROUTES
// ==========================================
app.use("/api/mission", nodeRedMissionRoutes);

// ==========================================
// UNKNOWN ROUTES
// ==========================================

app.use((req, res) => {
  res.status(404).json({
    status: "error",

    message: "API endpoint not found.",
  });
});

// ==========================================
// START SERVER
// ==========================================

async function startServer() {
  try {
    if (!process.env.JWT_SECRET) {
      throw new Error("JWT_SECRET is missing from .env");
    }

    await db.query("SELECT 1");

    // Reset stale ambulance connections after server restart.
    db.execute(
      `UPDATE ambulance
   SET statut_connexion = 'HORS_LIGNE'
   WHERE statut_connexion = 'EN_LIGNE'`,
    );

    const httpServer = createServer(app);

    initializeSocket(httpServer);

    httpServer.listen(PORT, () => {
      console.log(`RouteVie API running at http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error(
      "Unable to start RouteVie:",

      error.message,
    );

    process.exit(1);
  }
}

startServer();
