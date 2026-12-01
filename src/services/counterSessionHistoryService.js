
import {
  collection,
  onSnapshot,
} from "firebase/firestore";

import { db } from "../firebase";

export const subscribeToCounterSessionHistory = (
  onSuccess,
  onError
) => {
  const historyRef = collection(db, "counterSessionHistory");

  return onSnapshot(
    historyRef,
    (snapshot) => {
      const sessions = snapshot.docs.map((document) => ({
        id: document.id,
        ...document.data(),
      }));

      const getMillis = (value) => {
        if (!value) return 0;

        if (typeof value.toMillis === "function") {
          return value.toMillis();
        }

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? 0 : date.getTime();
      };

      sessions.sort(
        (a, b) => getMillis(b.startedAt) - getMillis(a.startedAt)
      );

      onSuccess(sessions);
    },
    (error) => {
      console.error("Counter session history error:", error);
      onError?.(error);
    }
  );
};
