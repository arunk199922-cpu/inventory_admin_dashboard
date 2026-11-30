
import {
  addDoc,
  collection,
  serverTimestamp,
} from "firebase/firestore";

// Use the same Firebase db import path as your other admin services.
import { db } from "../firebase/firebase";

export const createOrderNotification = async ({
  recipientId,
  title,
  message,
  type,
  orderRequestId,
  orderNumber,
}) => {
  if (!recipientId) {
    throw new Error("Notification recipient is required.");
  }

  await addDoc(collection(db, "notifications"), {
    recipientId,
    title,
    message,
    type,
    orderRequestId: orderRequestId || "",
    orderNumber: orderNumber || "",
    isRead: false,
    createdAt: serverTimestamp(),
  });
};
