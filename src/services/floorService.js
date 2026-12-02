import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  where,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

const floorsCollection = collection(db, "floors");
const getTowerName = (towerName) => towerName?.trim() || "Tower A";

const hasDuplicateFloor = async (towerName, floorNumber, excludeId) => {
  const matchingFloors = await getDocs(
    query(floorsCollection, where("floorNumber", "==", floorNumber))
  );

  return matchingFloors.docs.some(
    (item) =>
      item.id !== excludeId &&
      getTowerName(item.data().towerName).toLowerCase() ===
        towerName.toLowerCase()
  );
};

// Create floor
export const createFloor = async (floorName, floorNumber, towerName) => {
  try {
    const name = floorName.trim();
    const number = Number(floorNumber);
    const tower = towerName.trim();

    if (!name || !tower || !Number.isInteger(number) || number < 0) {
      throw new Error("Please enter a valid tower, floor name, and number.");
    }

    if (await hasDuplicateFloor(tower, number)) {
      throw new Error("This floor number already exists in this tower.");
    }

    // Save floor in Firestore
    const docRef = await addDoc(floorsCollection, {
      floorName: name,
      floorNumber: number,
      towerName: tower,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    console.log("Floor successfully saved:", docRef.id);

    return docRef.id;

  } catch (error) {
    console.error("createFloor Firebase error:", error);
    throw error;
  }
};

// Get all floors
export const getFloors = async () => {
  const q = query(floorsCollection, orderBy("floorNumber", "asc"));
  const snapshot = await getDocs(q);

  return snapshot.docs.map((item) => ({
    id: item.id,
    ...item.data(),
    towerName: getTowerName(item.data().towerName),
  }));
};

// Update floor
export const updateFloor = async (id, floorName, floorNumber, towerName) => {
  const name = floorName.trim();
  const number = Number(floorNumber);
  const tower = towerName.trim();

  if (!name || !tower || !Number.isInteger(number) || number < 0) {
    throw new Error("Enter a valid tower, floor name, and floor number.");
  }

  if (await hasDuplicateFloor(tower, number, id)) {
    throw new Error("This floor number already exists in this tower.");
  }

  await updateDoc(doc(db, "floors", id), {
    floorName: name,
    floorNumber: number,
    towerName: tower,
    updatedAt: serverTimestamp(),
  });
};

// Activate / deactivate floor
export const toggleFloorStatus = async (id, isActive) => {
  await updateDoc(doc(db, "floors", id), {
    isActive: !isActive,
    updatedAt: serverTimestamp(),
  });
};

// Delete floor
export const removeFloor = async (id) => {
  // Check whether counters are assigned to this floor
  const countersQuery = query(
    collection(db, "counters"),
    where("floorId", "==", id)
  );

  const countersSnapshot = await getDocs(countersQuery);

  if (!countersSnapshot.empty) {
    throw new Error(
      "Cannot delete this floor because counters are assigned to it. Deactivate it instead."
    );
  }

  await deleteDoc(doc(db, "floors", id));
};
