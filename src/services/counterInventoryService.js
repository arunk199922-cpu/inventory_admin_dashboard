
import {
  collection,
  getDocs,
  query,
  where,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

const inventoryCollection = collection(db, "inventory");
const movementsCollection = collection(db, "stockMovements");

// ==========================================
// 1. GET ALL COUNTER INVENTORY
// ==========================================
export const getCounterInventory = async () => {
  const q = query(
    inventoryCollection,
    where("locationType", "==", "counter")
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
  }));
};

// ==========================================
// 2. GET COUNTER STOCK MOVEMENT HISTORY
// ==========================================
export const getCounterStockMovements = async () => {
  const q = query(
    movementsCollection,
    where("locationType", "==", "counter"),
    where("movementType", "==", "TRANSFER_IN")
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
