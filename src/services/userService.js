
import {
  collection,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

// Get all sales users
export const getSalesUsers = async () => {
  try {
    const usersRef = collection(db, "users");

    const q = query(
      usersRef,
      where("role", "==", "user")
    );

    const snapshot = await getDocs(q);

    return snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data(),
    }));
  } catch (error) {
    console.error("Get sales users error:", error);
    throw error;
  }
};

// Assign floor and counter to employee
export const assignUserLocation = async (
  userId,
  floorId,
  counterId
) => {
  try {
    if (!userId || !floorId || !counterId) {
      throw new Error("Please select a user, floor and counter.");
    }

    // Verify user
    const userRef = doc(db, "users", userId);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
      throw new Error("User does not exist.");
    }

    if (userSnapshot.data().role !== "user") {
      throw new Error("Only sales users can be assigned to counters.");
    }

    // Verify floor
    const floorRef = doc(db, "floors", floorId);
    const floorSnapshot = await getDoc(floorRef);

    if (!floorSnapshot.exists() || !floorSnapshot.data().isActive) {
      throw new Error("Selected floor is not active.");
    }

    // Verify counter
    const counterRef = doc(db, "counters", counterId);
    const counterSnapshot = await getDoc(counterRef);

    if (!counterSnapshot.exists() || !counterSnapshot.data().isActive) {
      throw new Error("Selected counter is not active.");
    }

    // Ensure counter belongs to selected floor
    if (counterSnapshot.data().floorId !== floorId) {
      throw new Error("Selected counter does not belong to this floor.");
    }

    await updateDoc(userRef, {
      floorId,
      floorName: floorSnapshot.data().floorName,
      counterId,
      counterName: counterSnapshot.data().counterName,
      updatedAt: serverTimestamp(),
    });

    return true;
  } catch (error) {
    console.error("Assign user location error:", error);
    throw error;
  }
};

// Remove floor and counter assignment
export const removeUserAssignment = async (userId) => {
  try {
    await updateDoc(doc(db, "users", userId), {
      floorId: "",
      floorName: "",
      counterId: "",
      counterName: "",
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error("Remove assignment error:", error);
    throw error;
  }
};
