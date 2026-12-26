const express = require("express");

const router = express.Router();

const { getDb } = require("../config/db");

// ========================================
// SANITIZE OPTIONS
// ========================================

function sanitizeOptions(rawOptions) {
    if (!Array.isArray(rawOptions)) return [];

    const cleaned = [];

    for (const g of rawOptions) {
        if (!g || typeof g !== "object") continue;

        const label =
            typeof g.label === "string"
                ? g.label.trim()
                : "";

        if (!label) continue;

        const type = g.type === "multi" ? "multi" : "single";
        const required = type === "single" && g.required === true;

        const items = [];

        if (Array.isArray(g.items)) {
            for (const it of g.items) {
                if (!it || typeof it !== "object") continue;

                const name =
                    typeof it.name === "string"
                        ? it.name.trim()
                        : "";

                if (!name) continue;

                const price = Number(it.price);

                if (!Number.isFinite(price) || price < 0) continue;

                items.push({ name, price });
            }
        }

        if (items.length === 0) continue;

        cleaned.push({
            id:
                typeof g.id === "string" && g.id.trim()
                    ? g.id.trim()
                    : `grp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            label,
            type,
            required,
            items
        });
    }

    return cleaned;
}

// ========================================
// GET /api/chefs-special
// ========================================

router.get("/", async (req, res) => {
    try {
        const db = getDb();

        const chefsSpecials = await db
            .collection("chefsSpecial")
            .find({})
            .sort({ createdAt: -1 })
            .toArray();

        return res.status(200).json({
            success: true,
            count: chefsSpecials.length,
            data: chefsSpecials
        });

    } catch (error) {
        console.error("❌ Error fetching Chef's Special items:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch Chef's Special items."
        });
    }
});

// ========================================
// POST /api/chefs-special
// ========================================

router.post("/", async (req, res) => {
    try {
        const {
            name,
            category,
            price,
            description,
            pageDescription,
            image,
            gallery,        
            available,
            options
        } = req.body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Chef's Special name is required."
            });
        }

        if (!category || typeof category !== "string" || !category.trim()) {
            return res.status(400).json({
                success: false,
                message: "Chef's Special category is required."
            });
        }

        const normalizedPrice = Number(price);

        if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
            return res.status(400).json({
                success: false,
                message: "Chef's Special price must be greater than 0."
            });
        }

        const now = new Date();

        const newChefSpecial = {
            name: name.trim(),
            category: category.trim().toLowerCase(),
            price: normalizedPrice,
            description:
                typeof description === "string"
                    ? description.trim()
                    : "",
            pageDescription:
                typeof pageDescription === "string" ? pageDescription.trim() : "",
            image:
                typeof image === "string"
                    ? image.trim()
                    : "",
            gallery: Array.isArray(gallery) 
                ? gallery.filter(url => typeof url === "string" && url.trim() !== "").map(url => url.trim()) 
                : [],
            available: available !== false,
            options: sanitizeOptions(options),
            createdAt: now,
            updatedAt: now
        };

        const db = getDb();

        const result = await db
            .collection("chefsSpecial")
            .insertOne(newChefSpecial);

        const io = req.app.get("io");
        if (io) io.emit("chefSpecialUpdated", { action: "added" });

        return res.status(201).json({
            success: true,
            message: "Chef's Special created successfully.",
            data: { ...newChefSpecial, _id: result.insertedId }
        });

    } catch (error) {
        console.error("❌ Error creating Chef's Special:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to create Chef's Special."
        });
    }
});

// ========================================
// PATCH /api/chefs-special/:id
// ========================================

router.patch("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const {
            name,
            category,
            price,
            description,
            pageDescription,
            image,
            gallery,        
            available,
            options
        } = req.body;

        const { ObjectId } = require("mongodb");

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Chef's Special ID."
            });
        }

        const objectId = new ObjectId(id);

        const db = getDb();

        const existingItem = await db
            .collection("chefsSpecial")
            .findOne({ _id: objectId });

        if (!existingItem) {
            return res.status(404).json({
                success: false,
                message: "Chef's Special item not found."
            });
        }

        const updateFields = {};

        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Chef's Special name cannot be empty."
                });
            }
            updateFields.name = name.trim();
        }

        if (category !== undefined) {
            if (typeof category !== "string" || !category.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Chef's Special category cannot be empty."
                });
            }
            updateFields.category = category.trim().toLowerCase();
        }

        if (price !== undefined) {
            const normalizedPrice = Number(price);
            if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Chef's Special price must be greater than 0."
                });
            }
            updateFields.price = normalizedPrice;
        }

        if (description !== undefined) {
            updateFields.description =
                typeof description === "string" ? description.trim() : "";
        }

                if (image !== undefined) {
            updateFields.image =
                typeof image === "string" ? image.trim() : "";
        }

        if (pageDescription !== undefined) {
            updateFields.pageDescription =
                typeof pageDescription === "string" ? pageDescription.trim() : "";
        }

        if (gallery !== undefined) {
            updateFields.gallery = Array.isArray(gallery) 
                ? gallery.filter(url => typeof url === "string" && url.trim() !== "").map(url => url.trim()) 
                : [];
        }

        if (available !== undefined) {
            updateFields.available = Boolean(available);
        }

        if (options !== undefined) {
            updateFields.options = sanitizeOptions(options);
        }

        if (options !== undefined) {
            updateFields.options = sanitizeOptions(options);
        }

        updateFields.updatedAt = new Date();

        const result = await db
            .collection("chefsSpecial")
            .updateOne(
                { _id: objectId },
                { $set: updateFields }
            );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Chef's Special item not found."
            });
        }

        const updatedItem = await db
            .collection("chefsSpecial")
            .findOne({ _id: objectId });

        const io = req.app.get("io");
        if (io) io.emit("chefSpecialUpdated", { action: "updated" });

        return res.status(200).json({
            success: true,
            message: "Chef's Special updated successfully.",
            data: updatedItem
        });

    } catch (error) {
        console.error("❌ Error updating Chef's Special:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to update Chef's Special."
        });
    }
});

// ========================================
// DELETE /api/chefs-special/:id
// ========================================

router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { ObjectId } = require("mongodb");

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid Chef's Special ID."
            });
        }

        const db = getDb();

        const result = await db
            .collection("chefsSpecial")
            .deleteOne({ _id: new ObjectId(id) });

        if (result.deletedCount !== 1) {
            return res.status(404).json({
                success: false,
                message: "Chef's Special item not found."
            });
        }

        const io = req.app.get("io");
        if (io) io.emit("chefSpecialUpdated", { action: "deleted" });

        return res.status(200).json({
            success: true,
            message: "Chef's Special deleted successfully."
        });

    } catch (error) {
        console.error("❌ Error deleting Chef's Special:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete Chef's Special."
        });
    }
});

module.exports = router;