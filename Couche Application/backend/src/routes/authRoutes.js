import express from "express";

import {
  registerHospital,
  loginHospital,
  connectAmbulanceDevice,
  logoutDriver,
} from "../controllers/authController.js";

import {
  authenticateToken,
  requireRole,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ==========================================
// HOSPITAL AUTHENTICATION
// ==========================================

router.post("/hospital/register", registerHospital);

router.post("/hospital/login", loginHospital);

// ==========================================
// AMBULANCE DEVICE CONNECTION
// ==========================================

router.post("/ambulance/connect", connectAmbulanceDevice);

// ==========================================
// AMBULANCE DEVICE DISCONNECTION
// ==========================================

router.post(
  "/driver/logout",
  authenticateToken,
  requireRole("driver"),
  logoutDriver,
);

export default router;
