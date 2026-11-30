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

// Create floor
export const createFloor = async (floorName, floorNumber) => {
  try {
    const name = floorName.trim();
    const number = Number(floorNumber);

    if (!name || !Number.isInteger(number) || number < 0) {
      throw new Error("Please enter a valid floor name and number.");
    }

    // Check duplicate floor number
    const floorsRef = collection(db, "floors");

    const duplicateQuery = query(
      floorsRef,
      where("floorNumber", "==", number)
    );

    const duplicateSnapshot = await getDocs(duplicateQuery);

    if (!duplicateSnapshot.empty) {
      throw new Error("This floor number already exists.");
    }

    // Save floor in Firestore
    const docRef = await addDoc(floorsRef, {
      floorName: name,
      floorNumber: number,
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
  }));
};

// Update floor
export const updateFloor = async (id, floorName, floorNumber) => {
  const name = floorName.trim();
  const number = Number(floorNumber);

  if (!name || !Number.isInteger(number) || number < 0) {
    throw new Error("Enter a valid floor name and floor number.");
  }

  const duplicateQuery = query(
    floorsCollection,
    where("floorNumber", "==", number)
  );

  const duplicateSnapshot = await getDocs(duplicateQuery);

  const duplicate = duplicateSnapshot.docs.find(
    (item) => item.id !== id
  );

  if (duplicate) {
    throw new Error("This floor number already exists.");
  }

  await updateDoc(doc(db, "floors", id), {
    floorName: name,
    floorNumber: number,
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
