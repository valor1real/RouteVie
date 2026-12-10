import express from "express";

import {
  getAmbulances,
  addAmbulance,
  updateAmbulance,
  deleteAmbulance,
} from "../controllers/ambulanceController.js";

const router = express.Router();

router.get("/", getAmbulances);

router.post("/", addAmbulance);

router.put("/:id", updateAmbulance);

router.delete("/:id", deleteAmbulance);

export default router;
