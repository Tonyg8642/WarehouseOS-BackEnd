import "dotenv/config";
import { webcrypto } from "crypto";
import express from "express";
import cors from "cors";
import { connectDB } from "./database/index.js";
import inventoryRouter from "./routes/inventory.js";
import authRouter from "./routes/auth.js";
import webauthnRouter from "./routes/webauthn.js";
import { errorHandler } from "./middlewares/errorHandler.js";

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

const app = express();
const PORT = process.env.PORT || 3001;

// ── Middleware ──────────────────────────────────────────────
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

// ── Routes ──────────────────────────────────────────────────
app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
app.use("/api/auth", authRouter);
app.use("/api/webauthn", webauthnRouter);
app.use("/api/inventory", inventoryRouter);

// ── Error handling (must come last) ─────────────────────────
app.use(errorHandler);

// ── Start ────────────────────────────────────────────────────
connectDB()
  .then(() =>
    app.listen(PORT, () =>
      console.log(`Server running on http://localhost:${PORT}`),
    ),
  )
  .catch((err) => {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(1);
  });
