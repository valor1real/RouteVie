import express from "express";
import process from "node:process";
import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";

import {
  getMissions,
  receiveMissionPacket,
} from "../controllers/missionController.js";

import {
  getJournalAmbulances,
  getAmbulanceJournal,
} from "../controllers/ambulanceJournalController.js";

import {
  getHistorique,
  receiveHistoriquePacket,
} from "../controllers/historiqueController.js";

// ==========================================
// HOSPITAL MISSION + HISTORY ROUTES
// Mounted at /api/missions with hospital JWT protection.
// ==========================================

const router = express.Router();

router.get("/", getMissions);
router.get("/historique", getHistorique);

// ==========================================
// AMBULANCE JOURNAL
// ==========================================
router.get("/journal/ambulances", getJournalAmbulances);
router.get("/journal/ambulance/:id", getAmbulanceJournal);

// ==========================================
// NODE-RED ROUTES
// Mounted at /api/mission.
// Both endpoints use the same IoT API key.
// ==========================================

export const nodeRedMissionRoutes = express.Router();

nodeRedMissionRoutes.use((req, res, next) => {
  const expectedKey = process.env.NODE_RED_API_KEY;
  const providedKey = req.get("x-routevie-iot-key");

  if (!expectedKey) {
    return res.status(503).json({
      status: "error",
      message: "Node-RED API key is not configured.",
    });
  }

  if (!providedKey) {
    return res.status(401).json({
      status: "error",
      message: "Authentication required.",
    });
  }

  const expected = Buffer.from(expectedKey);
  const provided = Buffer.from(providedKey);

  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    return res.status(401).json({
      status: "error",
      message: "Invalid API key.",
    });
  }

  next();
});

nodeRedMissionRoutes.post("/", receiveMissionPacket);
nodeRedMissionRoutes.post("/historique", receiveHistoriquePacket);

export default router;
