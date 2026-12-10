import express from "express";

import {
  getCarrefours,
  getCarrefourById,
  createCarrefour,
  updateCarrefour,
  deleteCarrefour,
} from "../controllers/carrefourController.js";

const router = express.Router();

router.get("/", getCarrefours);
router.get("/:id", getCarrefourById);
router.post("/", createCarrefour);
router.put("/:id", updateCarrefour);
router.delete("/:id", deleteCarrefour);

export default router;
