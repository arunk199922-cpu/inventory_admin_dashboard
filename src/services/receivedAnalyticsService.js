import {
  collection,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";

import { db } from "../firebase";

export const subscribeToReceivedAnalytics = (onData, onError) => {
  const q = query(
    collection(db, "stockMovements"),
    where("movementType", "==", "RECEIVE_IN")
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const movements = snapshot.docs.map((item) => ({
        id: item.id,
        ...item.data(),
      }));

      console.log("Received stock movements:", movements);

      onData(movements);
    },
    (error) => {
      console.error("Received analytics Firestore error:", error);
      onError(error);
    }
  );
};