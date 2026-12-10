import express from "express";

import {
  getHospitalProfile,
  updateHospitalProfile,
  changeHospitalPassword,
} from "../controllers/hospitalController.js";

const router = express.Router();

router.get("/profile", getHospitalProfile);

router.put("/profile", updateHospitalProfile);

router.put("/password", changeHospitalPassword);

export default router;
