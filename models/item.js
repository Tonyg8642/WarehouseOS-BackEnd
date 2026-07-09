import mongoose from "mongoose";

const itemSchema = new mongoose.Schema(
  {
    itemNumber: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    department: { type: String, required: true },
    brand: { type: String, default: "Kirkland Signature" },
    price: { type: Number, required: true },
    quantity: { type: Number, default: 0 },
    warehouse: { type: String, default: "Costco Irvine" },
    aisle: { type: String },
    bay: { type: String },
    image: { type: String, default: "/images/placeholder.png" },
  },
  { timestamps: true },
);

itemSchema.index({ name: "text", department: "text", brand: "text" });

export const Item = mongoose.model("Item", itemSchema);
