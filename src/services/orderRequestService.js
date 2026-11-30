
import {
  collection,
  doc,
  getDocs,
  addDoc,
  serverTimestamp,
  runTransaction,
} from "firebase/firestore";

import { db, auth } from "../firebase";

const requestsCollection = collection(db, "orderRequests");

// ==========================================
// HELPER: CREATE SALES USER NOTIFICATION
// ==========================================

const createOrderNotification = async ({
  recipientId,
  title,
  message,
  type,
  orderRequestId,
  orderNumber,
}) => {
  if (!recipientId) {
    console.warn(
      "Notification skipped: recipientId is missing."
    );
    return;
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

// ==========================================
// HELPER: NOTIFICATION FAILURE HANDLER
// ==========================================

const sendNotificationSafely = async (notificationData) => {
  try {
    await createOrderNotification(notificationData);
  } catch (error) {
    // The order transaction has already succeeded.
    // Do not report the order action itself as failed.
    console.error(
      "Order notification creation failed:",
      error
    );
  }
};

// ==========================================
// 1. GET ALL STOCK REQUESTS
// ==========================================

export const getOrderRequests = async () => {
  const snapshot = await getDocs(requestsCollection);

  return snapshot.docs
    .map((item) => ({
      id: item.id,
      ...item.data(),
    }))
    .sort((a, b) => {
      const dateA = a.createdAt?.toMillis?.() || 0;
      const dateB = b.createdAt?.toMillis?.() || 0;

      return dateB - dateA;
    });
};

// ==========================================
// 2. APPROVE REQUEST AND RESERVE WAREHOUSE STOCK
// ==========================================

export const approveOrderRequest = async (
  requestId,
  approvedItems,
  adminRemarks = ""
) => {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Please log in as an admin.");
  }

  if (!Array.isArray(approvedItems) || approvedItems.length === 0) {
    throw new Error("No products found in this request.");
  }

  const requestRef = doc(db, "orderRequests", requestId);

  // This variable receives the request data from
  // the successful transaction for notification creation.
  let notificationData = null;

  await runTransaction(db, async (transaction) => {
    const requestSnapshot = await transaction.get(requestRef);

    if (!requestSnapshot.exists()) {
      throw new Error("Stock request not found.");
    }

    const requestData = requestSnapshot.data();

    if (requestData.status !== "pending") {
      throw new Error(
        "This request has already been processed or is no longer pending."
      );
    }

    const requestedItems = requestData.items || [];

    if (approvedItems.length !== requestedItems.length) {
      throw new Error(
        "The approved product list does not match the request."
      );
    }

    const updates = [];
    const warehouseRefs = [];

    for (let index = 0; index < requestedItems.length; index++) {
      const requestedItem = requestedItems[index];
      const approvedItem = approvedItems[index];

      if (approvedItem.productId !== requestedItem.productId) {
        throw new Error("Invalid product in approval details.");
      }

      const requestedQty = Number(
        requestedItem.requestedQuantity
      );

      const approvedQty = Number(
        approvedItem.approvedQuantity
      );

      if (
        !Number.isFinite(approvedQty) ||
        approvedQty < 0 ||
        approvedQty > requestedQty
      ) {
        throw new Error(
          `Invalid approved quantity for ${requestedItem.productName}.`
        );
      }

      updates.push({
        ...requestedItem,
        approvedQuantity: approvedQty,
      });

      if (approvedQty > 0) {
        warehouseRefs.push({
          productId: requestedItem.productId,
          productName: requestedItem.productName,
          approvedQuantity: approvedQty,
          ref: doc(
            db,
            "inventory",
            `warehouse_${requestedItem.productId}`
          ),
        });
      }
    }

    if (!updates.some((item) => item.approvedQuantity > 0)) {
      throw new Error(
        "Approve at least one product quantity. Use Reject to reject the request."
      );
    }

    // ----------------------------------
    // READ WAREHOUSE DOCUMENTS
    // ----------------------------------

    const warehouseSnapshots = [];

    for (const warehouse of warehouseRefs) {
      const snapshot = await transaction.get(warehouse.ref);

      if (!snapshot.exists()) {
        throw new Error(
          `Warehouse inventory not found for ${warehouse.productName}.`
        );
      }

      warehouseSnapshots.push({
        ...warehouse,
        snapshot,
      });
    }

    // ----------------------------------
    // VALIDATE AVAILABLE STOCK
    // ----------------------------------

    for (const warehouse of warehouseSnapshots) {
      const data = warehouse.snapshot.data();

      const available = Number(data.availableQuantity || 0);
      const reserved = Number(data.reservedQuantity || 0);

      const freeStock = available - reserved;

      if (warehouse.approvedQuantity > freeStock) {
        throw new Error(
          `Insufficient warehouse stock for ${warehouse.productName}. Available to reserve: ${freeStock}.`
        );
      }
    }

    // ----------------------------------
    // RESERVE WAREHOUSE STOCK
    // ----------------------------------

    for (const warehouse of warehouseSnapshots) {
      const data = warehouse.snapshot.data();

      transaction.update(warehouse.ref, {
        reservedQuantity:
          Number(data.reservedQuantity || 0) +
          warehouse.approvedQuantity,
        updatedAt: serverTimestamp(),
      });
    }

    // ----------------------------------
    // DETERMINE APPROVAL STATUS
    // ----------------------------------

    const isFullyApproved = updates.every(
      (item) =>
        item.approvedQuantity ===
        Number(item.requestedQuantity)
    );

    const newStatus = isFullyApproved
      ? "approved"
      : "partiallyApproved";

    // ----------------------------------
    // UPDATE REQUEST
    // ----------------------------------

    transaction.update(requestRef, {
      items: updates,
      status: newStatus,
      adminId: currentUser.uid,
      adminRemarks: String(adminRemarks).trim(),
      approvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Save notification information.
    // Do not write notifications inside this transaction.
    notificationData = {
      recipientId: requestData.requestedBy,
      title: isFullyApproved
        ? "Stock Request Approved"
        : "Stock Request Partially Approved",
      message: isFullyApproved
        ? "Your stock request has been approved by the admin."
        : "Your stock request has been partially approved by the admin.",
      type: newStatus,
      orderRequestId: requestId,
      orderNumber: requestData.orderNumber || requestId,
    };
  });

  // ----------------------------------
  // CREATE NOTIFICATION AFTER APPROVAL
  // ----------------------------------

  if (notificationData) {
    await sendNotificationSafely(notificationData);
  }

  return true;
};

// ==========================================
// 3. REJECT REQUEST
// ==========================================

export const rejectOrderRequest = async (
  requestId,
  adminRemarks = ""
) => {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Please log in as an admin.");
  }

  const requestRef = doc(db, "orderRequests", requestId);

  let notificationData = null;

  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(requestRef);

    if (!snapshot.exists()) {
      throw new Error("Stock request not found.");
    }

    const requestData = snapshot.data();

    if (requestData.status !== "pending") {
      throw new Error("This request is no longer pending.");
    }

    // Update order request.
    transaction.update(requestRef, {
      status: "rejected",
      adminId: currentUser.uid,
      adminRemarks: String(adminRemarks).trim(),
      rejectedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Save notification information.
    notificationData = {
      recipientId: requestData.requestedBy,
      title: "Stock Request Rejected",
      message:
        String(adminRemarks).trim() ||
        "Your stock request has been rejected by the admin.",
      type: "rejected",
      orderRequestId: requestId,
      orderNumber: requestData.orderNumber || requestId,
    };
  });

  // ----------------------------------
  // CREATE NOTIFICATION AFTER REJECTION
  // ----------------------------------

  if (notificationData) {
    await sendNotificationSafely(notificationData);
  }

  return true;
};
