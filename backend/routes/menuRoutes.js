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
// GET /api/menu
// ========================================

router.get("/", async (req, res) => {
    try {
        const db = getDb();

        const menuItems = await db
            .collection("menu")
            .find({})
            .sort({ createdAt: -1 })
            .toArray();

        return res.status(200).json({
            success: true,
            count: menuItems.length,
            data: menuItems
        });

    } catch (error) {
        console.error("❌ Error fetching menu items:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch menu items."
        });
    }
});

// ========================================
// POST /api/menu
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
            options
        } = req.body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Menu item name is required."
            });
        }

        if (!category || typeof category !== "string" || !category.trim()) {
            return res.status(400).json({
                success: false,
                message: "Menu item category is required."
            });
        }

        const normalizedPrice = Number(price);

        if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
            return res.status(400).json({
                success: false,
                message: "Menu item price must be greater than 0."
            });
        }

        const now = new Date();

        const newMenuItem = {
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
            available: true,
            options: sanitizeOptions(options),
            createdAt: now,
            updatedAt: now
        };

        const db = getDb();

        const result = await db
            .collection("menu")
            .insertOne(newMenuItem);

        const io = req.app.get("io");
        if (io) io.emit("menuUpdated", { action: "added" });

        return res.status(201).json({
            success: true,
            message: "Menu item created successfully.",
            data: { ...newMenuItem, _id: result.insertedId }
        });

    } catch (error) {
        console.error("❌ Error creating menu item:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to create menu item."
        });
    }
});

// ========================================
// PATCH /api/menu/:id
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
                message: "Invalid menu item ID."
            });
        }

        const updateFields = {};

        if (name !== undefined) {
            if (typeof name !== "string" || !name.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Menu item name cannot be empty."
                });
            }
            updateFields.name = name.trim();
        }

        if (category !== undefined) {
            if (typeof category !== "string" || !category.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Menu item category cannot be empty."
                });
            }
            updateFields.category = category.trim().toLowerCase();
        }

        if (price !== undefined) {
            const normalizedPrice = Number(price);
            if (!Number.isFinite(normalizedPrice) || normalizedPrice <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Menu item price must be greater than 0."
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

        const db = getDb();

        const result = await db
            .collection("menu")
            .updateOne(
                { _id: new ObjectId(id) },
                { $set: updateFields }
            );

        if (result.matchedCount === 0) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found."
            });
        }

        const updatedItem = await db
            .collection("menu")
            .findOne({ _id: new ObjectId(id) });

        const io = req.app.get("io");
        if (io) io.emit("menuUpdated", { action: "updated" });

        return res.status(200).json({
            success: true,
            message: "Menu item updated successfully.",
            data: updatedItem
        });

    } catch (error) {
        console.error("❌ Error updating menu item:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to update menu item."
        });
    }
});

// ========================================
// DELETE /api/menu/:id
// ========================================

router.delete("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        const { ObjectId } = require("mongodb");

        if (!ObjectId.isValid(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid menu item ID."
            });
        }

        const db = getDb();

        const result = await db
            .collection("menu")
            .deleteOne({ _id: new ObjectId(id) });

        if (result.deletedCount !== 1) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found."
            });
        }

        const io = req.app.get("io");
        if (io) io.emit("menuUpdated", { action: "deleted" });

        return res.status(200).json({
            success: true,
            message: "Menu item deleted successfully."
        });

    } catch (error) {
        console.error("❌ Error deleting menu item:");
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete menu item."
        });
    }
});

module.exports = router;