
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

    const q = query(usersRef, where("role", "==", "user"));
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

// Assign multiple floors and counters to a sales user.
//
// assignments format:
// [
//   {
//     floorId: "floor_1",
//     counterIds: ["counter_1", "counter_2"]
//   }
// ]
export const assignUserLocations = async (userId, assignments) => {
  try {
    if (!userId) {
      throw new Error("Please select a sales user.");
    }

    if (!Array.isArray(assignments) || assignments.length === 0) {
      throw new Error("Please assign at least one floor and counter.");
    }

    const userRef = doc(db, "users", userId);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
      throw new Error("User does not exist.");
    }

    if (userSnapshot.data().role !== "user") {
      throw new Error("Only sales users can be assigned to counters.");
    }

    const normalizedAssignments = [];
    const assignedFloorIds = [];
    const assignedCounterIds = [];

    for (const assignment of assignments) {
      const floorId = assignment.floorId;
      const counterIds = [
        ...new Set(assignment.counterIds || []),
      ];

      if (!floorId || counterIds.length === 0) {
        throw new Error(
          "Every assigned floor must have at least one counter."
        );
      }

      if (assignedFloorIds.includes(floorId)) {
        throw new Error("A floor has been selected more than once.");
      }

      const floorSnapshot = await getDoc(doc(db, "floors", floorId));

      if (!floorSnapshot.exists() || floorSnapshot.data().isActive !== true) {
        throw new Error("One of the selected floors is not active.");
      }

      const floorData = floorSnapshot.data();
      const counters = [];

      for (const counterId of counterIds) {
        if (assignedCounterIds.includes(counterId)) {
          throw new Error("A counter has been selected more than once.");
        }

        const counterSnapshot = await getDoc(
          doc(db, "counters", counterId)
        );

        if (
          !counterSnapshot.exists() ||
          counterSnapshot.data().isActive !== true
        ) {
          throw new Error(
            `Counter ${counterId} does not exist or is inactive.`
          );
        }

        const counterData = counterSnapshot.data();

        if (counterData.floorId !== floorId) {
          throw new Error(
            `${counterData.counterName || counterId} does not belong to ${floorData.floorName}.`
          );
        }

        assignedCounterIds.push(counterId);

        counters.push({
          id: counterId,
          name: counterData.counterName || "",
        });
      }

      assignedFloorIds.push(floorId);

      normalizedAssignments.push({
        floorId,
        floorName: floorData.floorName || "",
        counterIds,
        counters,
      });
    }

    await updateDoc(userRef, {
      assignedLocations: normalizedAssignments,
      assignedFloorIds,
      assignedCounterIds,

      // Legacy fields retained temporarily for older screens.
      // These represent only the first assigned location.
      floorId: normalizedAssignments[0]?.floorId || "",
      floorName: normalizedAssignments[0]?.floorName || "",
      counterId: normalizedAssignments[0]?.counterIds[0] || "",
      counterName: normalizedAssignments[0]?.counters[0]?.name || "",

      updatedAt: serverTimestamp(),
    });

    return true;
  } catch (error) {
    console.error("Assign user locations error:", error);
    throw error;
  }
};

// Remove all floor and counter assignments
export const removeUserAssignment = async (userId) => {
  try {
    if (!userId) {
      throw new Error("Please select a user.");
    }

    const userRef = doc(db, "users", userId);
    const userSnapshot = await getDoc(userRef);

    if (!userSnapshot.exists()) {
      throw new Error("User does not exist.");
    }

    await updateDoc(userRef, {
      assignedLocations: [],
      assignedFloorIds: [],
      assignedCounterIds: [],

      // Clear legacy fields
      floorId: "",
      floorName: "",
      counterId: "",
      counterName: "",

      updatedAt: serverTimestamp(),
    });

    return true;
  } catch (error) {
    console.error("Remove user assignment error:", error);
    throw error;
  }
};
