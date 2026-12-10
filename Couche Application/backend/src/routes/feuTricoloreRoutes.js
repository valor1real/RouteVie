import express from "express";

import {
  getFeuxTricolores,
  getFeuTricoloreById,
  createFeuTricolore,
  updateFeuTricolore,
  updateFeuAssignment,
  deleteFeuTricolore,
} from "../controllers/feuTricoloreController.js";

const router = express.Router();

router.get("/", getFeuxTricolores);
router.get("/:id", getFeuTricoloreById);
router.post("/", createFeuTricolore);
router.put("/:id", updateFeuTricolore);
router.patch("/:id/assignment", updateFeuAssignment);
router.delete("/:id", deleteFeuTricolore);

export default router;
