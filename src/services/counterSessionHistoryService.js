
import {
  collection,
  getDocs,
  onSnapshot,
} from "firebase/firestore";

import { db } from "../firebase";

const getMillis = (value) => {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
};

const mapAndSortSessions = (snapshot) =>
  snapshot.docs
    .map((document) => ({
      id: document.id,
      ...document.data(),
    }))
    .sort((a, b) => getMillis(b.startedAt) - getMillis(a.startedAt));

export const getCounterSessionHistory = async () => {
  const snapshot = await getDocs(collection(db, "counterSessionHistory"));
  return mapAndSortSessions(snapshot);
};

export const subscribeToCounterSessionHistory = (
  onSuccess,
  onError
) => {
  const historyRef = collection(db, "counterSessionHistory");

  return onSnapshot(
    historyRef,
    (snapshot) => {
      onSuccess(mapAndSortSessions(snapshot));
    },
    (error) => {
      console.error("Counter session history error:", error);
      onError?.(error);
    }
  );
};
