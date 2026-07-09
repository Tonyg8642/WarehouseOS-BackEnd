import { Router } from "express";
import {
  getItems,
  getItem,
  createItem,
  updateItem,
  deleteItem,
} from "../controllers/inventory.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

// Public reads
router.get("/", getItems);
router.get("/:itemNumber", getItem);

// Protected writes (require valid JWT)
router.post("/", requireAuth, createItem);
router.put("/:itemNumber", requireAuth, updateItem);
router.delete("/:itemNumber", requireAuth, deleteItem);

export default router;
