import { Router } from "express";

import {
  getCurrentDriverMission,
  startTestMission,
  finishTestMission,
  saveMissionDescription,
  updateTestMissionLocation,
} from "../controllers/driverMissionController.js";

const router = Router();

// Current active mission
router.get("/current", getCurrentDriverMission);

// TEMPORARY TEST BUTTONS — KEEP THESE
router.post("/test/start", startTestMission);
router.post("/test/location", updateTestMissionLocation);
router.post("/test/finish", finishTestMission);

// Optional description of a completed mission
router.patch("/:id/description", saveMissionDescription);

export default router;
