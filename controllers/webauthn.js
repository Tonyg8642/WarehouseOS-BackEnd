import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "@simplewebauthn/server";
import crypto from "crypto";
import { User } from "../models/user.js";
import { BadRequestError } from "../utils/errors.js";
import jwt from "jsonwebtoken";

const RP_ID = process.env.WEBAUTHN_RP_ID || "localhost";
const RP_NAME = "WarehouseOS";
const ORIGIN = process.env.WEBAUTHN_ORIGIN || "http://localhost:5173";

function signToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

// POST /api/webauthn/register-options
// Step 1: Client requests a challenge for credential registration
export async function registerOptions(req, res, next) {
  try {
    const { employeeId } = req.body;
    if (!employeeId) {
      return next(new BadRequestError("employeeId is required"));
    }

    const user = await User.findOne({ employeeId });
    if (!user) {
      return next(new BadRequestError("User not found"));
    }

    const options = generateRegistrationOptions({
      rpID: RP_ID,
      rpName: RP_NAME,
      userID: user._id.toString(),
      userName: employeeId,
      userDisplayName: user.name,
      // Require resident key (passkey) so it can be used on other devices
      residentKey: "required",
      authenticatorSelection: {
        userVerification: "required", // Force biometric/PIN
        residentKey: "required",
        authenticatorAttachment: "platform", // Platform authenticator only
      },
      timeout: 60000,
      attestation: "none",
      supportedAlgorithmIDs: [-7, -257], // ES256, RS256
    });

    // Store the exact challenge sent to the client
    user.currentChallenge = options.challenge;
    await user.save();

    res.json(options);
  } catch (err) {
    next(err);
  }
}

// POST /api/webauthn/register-verify
// Step 2: Client sends credential response; server verifies and stores
export async function registerVerify(req, res, next) {
  try {
    const { employeeId, credentialName, credential } = req.body;
    if (!employeeId || !credential) {
      return next(
        new BadRequestError("employeeId and credential are required"),
      );
    }

    const user = await User.findOne({ employeeId });
    if (!user || !user.currentChallenge) {
      return next(new BadRequestError("Invalid registration state"));
    }

    const expectedChallenge = user.currentChallenge;

    // Verify the credential response
    const verified = await verifyRegistrationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
    });

    if (!verified.verified) {
      return next(new BadRequestError("Credential verification failed"));
    }

    // Extract and store the public key
    const credentialIDBuffer = Buffer.from(
      verified.registrationInfo.credentialID,
    );
    const credentialID = credentialIDBuffer.toString("base64");
    const publicKeyBuffer = verified.registrationInfo.credentialPublicKey;
    const publicKey = Buffer.from(publicKeyBuffer).toString("base64");

    // Check for duplicate credential
    if (user.credentials.some((c) => c.credentialId === credentialID)) {
      return next(new BadRequestError("This credential is already registered"));
    }

    // Add credential to user
    user.credentials.push({
      credentialId: credentialID,
      publicKey,
      signCount: verified.registrationInfo.signCount || 0,
      name: credentialName || "Face ID / Fingerprint",
    });

    // Clear temporary challenge
    user.currentChallenge = undefined;
    await user.save();

    const token = signToken(user._id);
    res.json({ success: true, token, user });
  } catch (err) {
    next(err);
  }
}

// POST /api/webauthn/authenticate-options
// Step 1: Client requests a challenge for authentication
export async function authenticateOptions(req, res, next) {
  try {
    const { employeeId } = req.body;
    if (!employeeId) {
      return next(new BadRequestError("employeeId is required"));
    }

    const user = await User.findOne({ employeeId });
    if (!user || user.credentials.length === 0) {
      return next(new BadRequestError("No passkeys registered for this user"));
    }

    // Build allowCredentials from user's stored credentials
    const allowCredentials = user.credentials.map((c) => ({
      id: Buffer.from(c.credentialId, "base64"),
      type: "public-key",
      transports: ["internal"],
    }));

    const options = generateAuthenticationOptions({
      rpID: RP_ID,
      timeout: 60000,
      userVerification: "required",
      allowCredentials,
    });

    // Store the exact challenge sent to the client
    user.currentChallenge = options.challenge;
    await user.save();

    res.json(options);
  } catch (err) {
    next(err);
  }
}

// POST /api/webauthn/authenticate-verify
// Step 2: Client sends assertion; server verifies and issues JWT
export async function authenticateVerify(req, res, next) {
  try {
    const { employeeId, credential } = req.body;
    if (!employeeId || !credential) {
      return next(
        new BadRequestError("employeeId and credential are required"),
      );
    }

    const user = await User.findOne({ employeeId });
    if (!user || !user.currentChallenge) {
      return next(new BadRequestError("Invalid authentication state"));
    }

    const expectedChallenge = user.currentChallenge;

    // Find the credential that was used
    const credentialID = credential.id;
    const storedCredential = user.credentials.find(
      (c) => c.credentialId === credentialID,
    );

    if (!storedCredential) {
      return next(new BadRequestError("Credential not found"));
    }

    // Verify the assertion
    const verified = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      credential: {
        id: Buffer.from(storedCredential.credentialId, "base64"),
        publicKey: Buffer.from(storedCredential.publicKey, "base64"),
        signCount: storedCredential.signCount,
        transports: ["internal"],
      },
    });

    if (!verified.verified) {
      return next(new BadRequestError("Authentication failed"));
    }

    // Update sign count (cloning detection)
    if (verified.authenticationInfo.signCount <= storedCredential.signCount) {
      console.warn(
        `Sign count did not increase for user ${employeeId}. Possible cloning attack.`,
      );
    }
    storedCredential.signCount = verified.authenticationInfo.signCount;

    // Clear temporary challenge
    user.currentChallenge = undefined;
    await user.save();

    // Issue JWT
    const token = signToken(user._id);
    res.json({ success: true, token, user });
  } catch (err) {
    next(err);
  }
}

// GET /api/webauthn/credentials (requires auth)
// List user's registered credentials
export async function listCredentials(req, res, next) {
  try {
    const user = await User.findById(req.userId);
    if (!user) return next(new BadRequestError("User not found"));

    // Return credentials without storing public keys in response
    const creds = user.credentials.map((c) => ({
      id: c.credentialId,
      name: c.name,
      createdAt: c.createdAt,
    }));

    res.json(creds);
  } catch (err) {
    next(err);
  }
}

// DELETE /api/webauthn/credentials/:credentialId (requires auth)
// Remove a registered credential
export async function deleteCredential(req, res, next) {
  try {
    const { credentialId } = req.params;

    const user = await User.findById(req.userId);
    if (!user) return next(new BadRequestError("User not found"));

    const before = user.credentials.length;
    user.credentials = user.credentials.filter(
      (c) => c.credentialId !== credentialId,
    );

    if (user.credentials.length === before) {
      return next(new BadRequestError("Credential not found"));
    }

    await user.save();
    res.json({ success: true, message: "Credential removed" });
  } catch (err) {
    next(err);
  }
}
