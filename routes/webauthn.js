import { Router } from "express";
import {
  registerOptions,
  registerVerify,
  authenticateOptions,
  authenticateVerify,
  listCredentials,
  deleteCredential,
} from "../controllers/webauthn.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();

// Registration: POST /api/webauthn/register-options → POST /api/webauthn/register-verify
router.post("/register-options", registerOptions);
router.post("/register-verify", registerVerify);

// Authentication: POST /api/webauthn/authenticate-options → POST /api/webauthn/authenticate-verify
router.post("/authenticate-options", authenticateOptions);
router.post("/authenticate-verify", authenticateVerify);

// Credential management (require auth)
router.get("/credentials", requireAuth, listCredentials);
router.delete("/credentials/:credentialId", requireAuth, deleteCredential);

export default router;
