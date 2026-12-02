
import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

const countersCollection = collection(db, "counters");

// Create counter
export const createCounter = async (
  counterName,
  floorId,
  location = ""
) => {
  try {
    const name = counterName.trim();

    if (!name || !floorId) {
      throw new Error("Counter name and floor are required.");
    }

    // Verify selected floor exists and is active
    const floorRef = doc(db, "floors", floorId);
    const { getDoc } = await import("firebase/firestore");
    const floorSnapshot = await getDoc(floorRef);

    if (!floorSnapshot.exists()) {
      throw new Error("Selected floor does not exist.");
    }

    if (!floorSnapshot.data().isActive) {
      throw new Error("Cannot create a counter under an inactive floor.");
    }

    // Prevent duplicate counter names under the same floor
    const duplicateQuery = query(
      countersCollection,
      where("floorId", "==", floorId),
      where("counterName", "==", name)
    );

    const duplicateSnapshot = await getDocs(duplicateQuery);

    if (!duplicateSnapshot.empty) {
      throw new Error("This counter already exists under the selected floor.");
    }

    const docRef = await addDoc(countersCollection, {
      counterName: name,
      floorId,
      floorName: floorSnapshot.data().floorName,
      towerName: floorSnapshot.data().towerName || "Tower A",
      location: location.trim(),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    console.log("Counter created:", docRef.id);

    return docRef.id;
  } catch (error) {
    console.error("createCounter error:", error);
    throw error;
  }
};

// Get counters
export const getCounters = async (floorId = null) => {
  let q;

  if (floorId) {
    q = query(
      countersCollection,
      where("floorId", "==", floorId)
    );
  } else {
    q = countersCollection;
  }

  const snapshot = await getDocs(q);

  return snapshot.docs
    .map((item) => ({
      id: item.id,
      ...item.data(),
    }))
    .sort((a, b) =>
      a.counterName.localeCompare(b.counterName)
    );
};

// Update counter
export const updateCounter = async (
  id,
  counterName,
  floorId,
  location = ""
) => {
  const name = counterName.trim();

  if (!name || !floorId) {
    throw new Error("Counter name and floor are required.");
  }

  const { getDoc } = await import("firebase/firestore");

  const floorSnapshot = await getDoc(doc(db, "floors", floorId));

  if (!floorSnapshot.exists() || !floorSnapshot.data().isActive) {
    throw new Error("Please select an active floor.");
  }

  const duplicateQuery = query(
    countersCollection,
    where("floorId", "==", floorId),
    where("counterName", "==", name)
  );

  const duplicateSnapshot = await getDocs(duplicateQuery);

  const duplicate = duplicateSnapshot.docs.find(
    (item) => item.id !== id
  );

  if (duplicate) {
    throw new Error("This counter already exists under the selected floor.");
  }

  await updateDoc(doc(db, "counters", id), {
    counterName: name,
    floorId,
    floorName: floorSnapshot.data().floorName,
    towerName: floorSnapshot.data().towerName || "Tower A",
    location: location.trim(),
    updatedAt: serverTimestamp(),
  });
};

// Activate / deactivate counter
export const toggleCounterStatus = async (id, isActive) => {
  await updateDoc(doc(db, "counters", id), {
    isActive: !isActive,
    updatedAt: serverTimestamp(),
  });
};

// Delete counter
export const removeCounter = async (id) => {
  // Do not delete counters that have assigned users
  const usersQuery = query(
    collection(db, "users"),
    where("counterId", "==", id)
  );

  const usersSnapshot = await getDocs(usersQuery);

  if (!usersSnapshot.empty) {
    throw new Error(
      "This counter has assigned users. Deactivate it instead."
    );
  }

  // Do not delete counters with inventory
  const inventoryQuery = query(
    collection(db, "inventory"),
    where("counterId", "==", id)
  );

  const inventorySnapshot = await getDocs(inventoryQuery);

  if (!inventorySnapshot.empty) {
    throw new Error(
      "This counter has inventory records. Deactivate it instead."
    );
  }

  // Do not delete counters with order history
  const ordersQuery = query(
    collection(db, "orderRequests"),
    where("counterId", "==", id)
  );

  const ordersSnapshot = await getDocs(ordersQuery);

  if (!ordersSnapshot.empty) {
    throw new Error(
      "This counter has order history. Deactivate it instead."
    );
  }

  await deleteDoc(doc(db, "counters", id));
};
