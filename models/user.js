import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const credentialSchema = new mongoose.Schema(
  {
    credentialId: { type: String, required: true, unique: true },
    publicKey: { type: String, required: true }, // Base64-encoded COSE public key
    signCount: { type: Number, default: 0 }, // Counter for cloning detection
    name: { type: String }, // e.g., "iPhone Face ID", "Windows Hello"
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const userSchema = new mongoose.Schema(
  {
    employeeId: { type: String, required: true, unique: true, trim: true },
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: { type: String, required: true, minlength: 6 },
    role: {
      type: String,
      enum: ["employee", "supervisor", "manager"],
      default: "employee",
    },
    department: { type: String },
    warehouse: { type: String, default: "Costco Irvine" },
    credentials: [credentialSchema], // WebAuthn credentials
    currentChallenge: { type: String }, // Temp challenge during registration/auth
  },
  { timestamps: true },
);

// Hash password before save
userSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Never send the password hash to clients
userSchema.set("toJSON", {
  transform(_doc, ret) {
    delete ret.password;
    return ret;
  },
});

export const User = mongoose.model("User", userSchema);
