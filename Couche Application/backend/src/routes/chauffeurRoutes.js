import { Router } from "express";

import {
  getChauffeurs,
  addChauffeur,
  updateChauffeur,
  deleteChauffeur,
} from "../controllers/chauffeurController.js";

const router = Router();

// ==========================================
// CHAUFFEURS ROUTES
// ==========================================

router.get("/", getChauffeurs);

router.post("/", addChauffeur);

router.put("/:id", updateChauffeur);

router.delete("/:id", deleteChauffeur);

export default router;
