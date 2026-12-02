
import {
  collection,
  doc,
  getDocs,
  query,
  where,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from "firebase/firestore";

import { db, auth } from "../firebase/firebase";

const inventoryCollection = collection(db, "inventory");
const movementsCollection = collection(db, "stockMovements");

// ==========================================
// HELPERS
// ==========================================
const normalizeText = (value) =>
  String(value ?? "").trim().toLowerCase();

const normalizeCSN = (value) =>
  String(value ?? "").trim().toUpperCase();

const normalizePrice = (value) => {
  const price = Number(value);
  return Number.isFinite(price) ? price.toFixed(2) : null;
};

const validateQuantity = (quantity) => {
  const amount = Number(quantity);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error("Quantity must be greater than zero.");
  }

  return amount;
};

// ==========================================
// 1. GET ALL WAREHOUSE INVENTORY
// ==========================================
export const getWarehouseInventory = async () => {
  const q = query(
    inventoryCollection,
    where("locationType", "==", "warehouse")
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));
};

// ==========================================
// 2. ADD OR REMOVE WAREHOUSE STOCK
// ==========================================
export const adjustWarehouseStock = async ({
  product,
  quantity,
  movementType,
  reason,
  lowStockLimit,
}) => {
  if (!auth.currentUser) {
    throw new Error("Please log in before updating stock.");
  }

  const amount = validateQuantity(quantity);
  const threshold = Number(lowStockLimit);

  if (!product?.id) {
    throw new Error("Please select a valid product.");
  }

  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new Error("Please enter a valid low-stock limit.");
  }

  if (!["IN", "OUT"].includes(movementType)) {
    throw new Error("Invalid stock movement type.");
  }

  if (!String(reason || "").trim()) {
    throw new Error("Please enter a reason.");
  }

  const inventoryRef = doc(
    db,
    "inventory",
    `warehouse_${product.id}`
  );

  const movementRef = doc(movementsCollection);

  await runTransaction(db, async (transaction) => {
    const inventorySnapshot = await transaction.get(inventoryRef);

    const existingData = inventorySnapshot.exists()
      ? inventorySnapshot.data()
      : {};

    const currentQuantity = Number(existingData.availableQuantity || 0);
    const reservedQuantity = Number(existingData.reservedQuantity || 0);

    const newQuantity =
      movementType === "IN"
        ? currentQuantity + amount
        : currentQuantity - amount;

    if (newQuantity < 0) {
      throw new Error(
        `Insufficient available stock. Current quantity: ${currentQuantity}`
      );
    }

    if (movementType === "OUT" && newQuantity < reservedQuantity) {
      throw new Error(
        `Cannot remove stock reserved for requests. Reserved quantity: ${reservedQuantity}`
      );
    }

    const now = serverTimestamp();

    transaction.set(inventoryRef, {
      ...existingData,
      productId: product.id,
      csnNumber: product.csnNumber,
      productName: product.productName,
      price: Number(product.price || 0),
      unit: product.unit || "",
      locationType: "warehouse",
      availableQuantity: newQuantity,
      reservedQuantity,
      lowStockLimit: threshold,
      updatedAt: now,
      createdAt: existingData.createdAt || now,
    });

    transaction.set(movementRef, {
      productId: product.id,
      productName: product.productName,
      csnNumber: product.csnNumber,
      price: Number(product.price || 0),
      locationType: "warehouse",
      movementType,
      quantity: amount,
      previousQuantity: currentQuantity,
      newQuantity,
      reason: String(reason).trim(),
      performedBy: auth.currentUser.uid,
      createdAt: now,
    });
  });

  return true;
};

// ==========================================
// 3. IMPORT WAREHOUSE STOCK FROM EXCEL
// ==========================================
// Duplicate identity = HSN + Product Name + Price.
// Exact duplicates are imported only once.
// Existing warehouse quantity is increased, not replaced.
// ==========================================
export const importWarehouseStock = async (items) => {
  if (!auth.currentUser) {
    throw new Error("Please log in before importing warehouse stock.");
  }

  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("No valid warehouse stock records to import.");
  }

  const seenProductKeys = new Set();
  const seenProductIds = new Set();
  const uniqueItems = [];
  let skippedDuplicates = 0;

  for (const item of items) {
    const product = item?.product;

    if (!product?.id) {
      throw new Error("An imported row has an invalid product.");
    }

    const csnNumber = normalizeCSN(product.csnNumber);
    const productName = normalizeText(product.productName);
    const priceKey = normalizePrice(product.price);

    if (!csnNumber || !productName || priceKey === null) {
      throw new Error(
        `Invalid HSN, product name or price for ${product.productName || "unknown product"}.`
      );
    }

    const productKey = `${csnNumber}|${productName}|${priceKey}`;

    if (seenProductKeys.has(productKey)) {
      skippedDuplicates += 1;
      continue;
    }

    if (seenProductIds.has(product.id)) {
      throw new Error(
        `Product "${product.productName}" was supplied more than once with conflicting product details.`
      );
    }

    seenProductKeys.add(productKey);
    seenProductIds.add(product.id);

    const quantity = validateQuantity(item.quantity);
    const lowStockLimit = Number(item.lowStockLimit);

    if (!Number.isFinite(lowStockLimit) || lowStockLimit < 0) {
      throw new Error(
        `Invalid low-stock limit for ${product.productName}.`
      );
    }

    uniqueItems.push({
      product,
      quantity,
      lowStockLimit,
      reason:
        String(item.reason || "Excel stock import").trim() ||
        "Excel stock import",
    });
  }

  if (uniqueItems.length === 0) {
    throw new Error("No unique stock records available to import.");
  }

  if (uniqueItems.length * 2 > 500) {
    throw new Error(
      "Too many unique products for one import. Please split the Excel file into smaller imports."
    );
  }

  const operations = uniqueItems.map((item) => ({
    ...item,
    inventoryRef: doc(
      db,
      "inventory",
      `warehouse_${item.product.id}`
    ),
    movementRef: doc(movementsCollection),
  }));

  await runTransaction(db, async (transaction) => {
    const snapshots = await Promise.all(
      operations.map((item) => transaction.get(item.inventoryRef))
    );

    operations.forEach((item, index) => {
      const snapshot = snapshots[index];
      const existingData = snapshot.exists() ? snapshot.data() : {};

      const previousQuantity = Number(
        existingData.availableQuantity || 0
      );
      const reservedQuantity = Number(
        existingData.reservedQuantity || 0
      );

      const newQuantity = previousQuantity + item.quantity;
      const now = serverTimestamp();

      transaction.set(item.inventoryRef, {
        ...existingData,
        productId: item.product.id,
        csnNumber: item.product.csnNumber,
        productName: item.product.productName,
        price: Number(item.product.price || 0),
        unit: item.product.unit || "",
        locationType: "warehouse",
        availableQuantity: newQuantity,
        reservedQuantity,
        lowStockLimit: item.lowStockLimit,
        createdAt: existingData.createdAt || now,
        updatedAt: now,
      });

      transaction.set(item.movementRef, {
        productId: item.product.id,
        productName: item.product.productName,
        csnNumber: item.product.csnNumber,
        price: Number(item.product.price || 0),
        locationType: "warehouse",
        movementType: "IN",
        quantity: item.quantity,
        previousQuantity,
        newQuantity,
        reason: item.reason,
        source: "excel_import",
        performedBy: auth.currentUser.uid,
        createdAt: now,
      });
    });
  });

  return {
    importedProducts: uniqueItems.length,
    importedQuantity: uniqueItems.reduce(
      (total, item) => total + item.quantity,
      0
    ),
    skippedDuplicates,
  };
};

// ==========================================
// 4. GET WAREHOUSE STOCK MOVEMENT HISTORY
// ==========================================
export const getWarehouseMovements = async () => {
  const q = query(
    movementsCollection,
    where("locationType", "==", "warehouse")
  );

  const snapshot = await getDocs(q);

  return snapshot.docs
    .map((item) => ({
      id: item.id,
      ...item.data(),
    }))
    .sort((a, b) => {
      const dateA =
        a.transferDate?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
      const dateB =
        b.transferDate?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
      return dateB - dateA;
    });
};

// ==========================================
// 5. TRANSFER WAREHOUSE STOCK TO COUNTER
// ==========================================
export const transferWarehouseToCounter = async ({
  product,
  floor,
  counter,
  quantity,
  lowStockLimit = 10,
  reason,
  transferDate,
}) => {
  if (!auth.currentUser) {
    throw new Error("Please log in before transferring stock.");
  }

  const amount = validateQuantity(quantity);
  const threshold = Number(lowStockLimit);

  if (!product?.id || !floor?.id || !counter?.id) {
    throw new Error(
      "Please select a valid product, floor and counter."
    );
  }

  if (counter.floorId !== floor.id) {
    throw new Error("Selected counter does not belong to this floor.");
  }

  if (!Number.isFinite(threshold) || threshold < 0) {
    throw new Error("Invalid low-stock limit.");
  }

  if (!String(reason || "").trim()) {
    throw new Error("Please enter a transfer reason.");
  }

  const dateValue = String(transferDate || "");

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    throw new Error("Please select a valid transfer date.");
  }

  const [year, month, day] = dateValue.split("-").map(Number);
  const effectiveDate = new Date(year, month - 1, day);

  if (
    effectiveDate.getFullYear() !== year ||
    effectiveDate.getMonth() !== month - 1 ||
    effectiveDate.getDate() !== day
  ) {
    throw new Error("Please select a valid transfer date.");
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (effectiveDate > today) {
    throw new Error("Transfer date cannot be in the future.");
  }

  const transferTimestamp = Timestamp.fromDate(effectiveDate);

  const warehouseRef = doc(
    db,
    "inventory",
    `warehouse_${product.id}`
  );

  const counterRef = doc(
    db,
    "inventory",
    `counter_${counter.id}_${product.id}`
  );

  const warehouseMovementRef = doc(movementsCollection);
  const counterMovementRef = doc(movementsCollection);

  await runTransaction(db, async (transaction) => {
    const warehouseSnapshot = await transaction.get(warehouseRef);
    const counterSnapshot = await transaction.get(counterRef);

    if (!warehouseSnapshot.exists()) {
      throw new Error("Warehouse stock not found for this product.");
    }

    const warehouseData = warehouseSnapshot.data();
    const warehouseAvailable = Number(
      warehouseData.availableQuantity || 0
    );

    const counterData = counterSnapshot.exists()
      ? counterSnapshot.data()
      : {};

    const counterAvailable = Number(
      counterData.availableQuantity || 0
    );
    const counterReserved = Number(
      counterData.reservedQuantity || 0
    );

    if (warehouseAvailable < amount) {
      throw new Error(
        `Insufficient warehouse stock. Available: ${warehouseAvailable}`
      );
    }

    const warehouseNewQuantity = warehouseAvailable - amount;
    const counterNewQuantity = counterAvailable + amount;
    const now = serverTimestamp();

    transaction.update(warehouseRef, {
      availableQuantity: warehouseNewQuantity,
      updatedAt: now,
    });

    transaction.set(counterRef, {
      ...counterData,
      productId: product.id,
      csnNumber: product.csnNumber,
      productName: product.productName,
      price: Number(product.price || 0),
      unit: product.unit || "",
      locationType: "counter",
      floorId: floor.id,
      floorName: floor.floorName,
      counterId: counter.id,
      counterName: counter.counterName,
      availableQuantity: counterNewQuantity,
      reservedQuantity: counterReserved,
      lowStockLimit: threshold,
      createdAt: counterData.createdAt || now,
      updatedAt: now,
    });

    const transferId = warehouseMovementRef.id;

    transaction.set(warehouseMovementRef, {
      transferId,
      productId: product.id,
      productName: product.productName,
      csnNumber: product.csnNumber,
      price: Number(product.price || 0),
      locationType: "warehouse",
      movementType: "TRANSFER_OUT",
      quantity: amount,
      previousQuantity: warehouseAvailable,
      newQuantity: warehouseNewQuantity,
      destinationType: "counter",
      floorId: floor.id,
      floorName: floor.floorName,
      counterId: counter.id,
      counterName: counter.counterName,
      reason: String(reason).trim(),
      performedBy: auth.currentUser.uid,
      transferDate: transferTimestamp,
      createdAt: now,
    });

    transaction.set(counterMovementRef, {
      transferId,
      productId: product.id,
      productName: product.productName,
      csnNumber: product.csnNumber,
      price: Number(product.price || 0),
      locationType: "counter",
      movementType: "TRANSFER_IN",
      quantity: amount,
      previousQuantity: counterAvailable,
      newQuantity: counterNewQuantity,
      sourceType: "warehouse",
      floorId: floor.id,
      floorName: floor.floorName,
      counterId: counter.id,
      counterName: counter.counterName,
      reason: String(reason).trim(),
      performedBy: auth.currentUser.uid,
      transferDate: transferTimestamp,
      createdAt: now,
    });
  });

  return true;
};
