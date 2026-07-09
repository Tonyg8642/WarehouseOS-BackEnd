import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { User } from "../models/user.js";
import { BadRequestError } from "../utils/errors.js";

function signToken(userId) {
  return jwt.sign({ sub: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
}

// POST /api/auth/register
export async function register(req, res, next) {
  try {
    const { employeeId, name, email, password, role, department } = req.body;

    if (!employeeId || !name || !email || !password) {
      return next(
        new BadRequestError(
          "employeeId, name, email, and password are required",
        ),
      );
    }

    const user = await User.create({
      employeeId,
      name,
      email,
      password,
      role,
      department,
    });
    const token = signToken(user._id);

    res.status(201).json({ token, user });
  } catch (err) {
    if (err.code === 11000) {
      return next(
        new BadRequestError("Employee ID or email already registered"),
      );
    }
    if (err.name === "ValidationError")
      return next(new BadRequestError(err.message));
    next(err);
  }
}

// POST /api/auth/login
export async function login(req, res, next) {
  try {
    const { employeeId, password } = req.body;

    if (!employeeId || !password) {
      return next(new BadRequestError("employeeId and password are required"));
    }

    const user = await User.findOne({ employeeId }).select("+password");
    if (!user)
      return next(new BadRequestError("Invalid employee ID or password"));

    const match = await bcrypt.compare(password, user.password);
    if (!match)
      return next(new BadRequestError("Invalid employee ID or password"));

    const token = signToken(user._id);
    // Return user without password (handled by toJSON transform)
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
}

// GET /api/auth/me  (requires auth middleware)
export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.userId).lean();
    if (!user) return next(new BadRequestError("User not found"));
    res.json(user);
  } catch (err) {
    next(err);
  }
}
