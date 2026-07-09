import { Item } from "../models/item.js";
import { NotFoundError, BadRequestError } from "../utils/errors.js";

// GET /api/inventory
export async function getItems(req, res, next) {
  try {
    const { name, department, brand, itemNumber, q } = req.query;
    const filter = {};

    if (q) {
      filter.$text = { $search: q };
    } else {
      if (name) filter.name = { $regex: name, $options: "i" };
      if (department) filter.department = { $regex: department, $options: "i" };
      if (brand) filter.brand = { $regex: brand, $options: "i" };
      if (itemNumber) filter.itemNumber = { $regex: itemNumber, $options: "i" };
    }

    const items = await Item.find(filter).lean();
    res.json(items);
  } catch (err) {
    next(err);
  }
}

// GET /api/inventory/:itemNumber
export async function getItem(req, res, next) {
  try {
    const item = await Item.findOne({
      itemNumber: req.params.itemNumber,
    }).lean();
    if (!item) return next(new NotFoundError("Item not found"));
    res.json(item);
  } catch (err) {
    next(err);
  }
}

// POST /api/inventory
export async function createItem(req, res, next) {
  try {
    const item = await Item.create(req.body);
    res.status(201).json(item);
  } catch (err) {
    if (err.name === "ValidationError")
      return next(new BadRequestError(err.message));
    next(err);
  }
}

// PUT /api/inventory/:itemNumber
export async function updateItem(req, res, next) {
  try {
    const item = await Item.findOneAndUpdate(
      { itemNumber: req.params.itemNumber },
      req.body,
      { new: true, runValidators: true },
    ).lean();
    if (!item) return next(new NotFoundError("Item not found"));
    res.json(item);
  } catch (err) {
    if (err.name === "ValidationError")
      return next(new BadRequestError(err.message));
    next(err);
  }
}

// DELETE /api/inventory/:itemNumber
export async function deleteItem(req, res, next) {
  try {
    const item = await Item.findOneAndDelete({
      itemNumber: req.params.itemNumber,
    });
    if (!item) return next(new NotFoundError("Item not found"));
    res.json({ message: "Deleted" });
  } catch (err) {
    next(err);
  }
}
