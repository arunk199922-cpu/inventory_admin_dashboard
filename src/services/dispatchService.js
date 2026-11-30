
import {
  collection,
  doc,
  getDocs,
  addDoc,
  query,
  where,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";

import { db, auth } from "../firebase";

// ==========================================
// HELPER: CREATE NOTIFICATION
// ==========================================

const createDispatchNotification = async ({
  recipientId,
  title,
  message,
  type,
  requestId,
  orderNumber,
  dispatchId,
}) => {
  if (!recipientId) {
    console.warn(
      "Dispatch notification skipped: recipientId is missing."
    );
    return;
  }

  await addDoc(collection(db, "notifications"), {
    recipientId,
    title,
    message,
    type,
    orderRequestId: requestId,
    orderNumber: orderNumber || requestId,
    dispatchId,
    isRead: false,
    createdAt: serverTimestamp(),
  });
};

// ==========================================
// HELPER: SEND NOTIFICATION SAFELY
// ==========================================

const sendDispatchNotificationSafely = async (notificationData) => {
  try {
    await createDispatchNotification(notificationData);
  } catch (error) {
    // Dispatch has already succeeded.
    // A notification failure must not make dispatch appear to fail.
    console.error(
      "Dispatch notification creation failed:",
      error
    );
  }
};

// ==========================================
// 1. GET APPROVED REQUESTS READY FOR DISPATCH
// ==========================================

export const getDispatchRequests = async () => {
  const requestsRef = collection(db, "orderRequests");

  const q = query(
    requestsRef,
    where("status", "in", [
      "approved",
      "partiallyApproved",
      "partiallyDispatched",
    ])
  );

  const snapshot = await getDocs(q);

  return snapshot.docs
    .map((item) => ({
      id: item.id,
      ...item.data(),
    }))
    .sort((a, b) => {
      const dateA = a.approvedAt?.toMillis?.() || 0;
      const dateB = b.approvedAt?.toMillis?.() || 0;

      return dateA - dateB;
    });
};

// ==========================================
// 2. DISPATCH APPROVED STOCK
// ==========================================


export const dispatchOrderStock = async (
  requestId,
  dispatchItems,
  dispatchRemarks = ""
) => {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error("Please log in as an admin.");
  }

  if (!Array.isArray(dispatchItems) || dispatchItems.length === 0) {
    throw new Error("No dispatch quantities provided.");
  }

  const requestRef = doc(db, "orderRequests", requestId);
  const dispatchId = doc(collection(db, "stockMovements")).id;

  let notificationData = null;

  await runTransaction(db, async (transaction) => {
    // ==========================================
    // 1. READ ORDER REQUEST
    // ==========================================

    const requestSnapshot = await transaction.get(requestRef);

    if (!requestSnapshot.exists()) {
      throw new Error("Order request not found.");
    }

    const requestData = requestSnapshot.data();

    const allowedStatuses = [
      "approved",
      "partiallyApproved",
      "partiallyDispatched",
    ];

    if (!allowedStatuses.includes(requestData.status)) {
      throw new Error("This request is not ready for dispatch.");
    }

    const requestItems = requestData.items || [];

    if (dispatchItems.length !== requestItems.length) {
      throw new Error("Dispatch items do not match the request.");
    }

    const updatedItems = [];
    const operations = [];

    // ==========================================
    // 2. VALIDATE DISPATCH QUANTITIES
    // ==========================================

    for (let index = 0; index < requestItems.length; index++) {
      const item = requestItems[index];
      const submitted = dispatchItems[index];

      if (submitted.productId !== item.productId) {
        throw new Error("Invalid product in dispatch details.");
      }

      const approved = Number(item.approvedQuantity || 0);
      const alreadyDispatched = Number(
        item.dispatchedQuantity || 0
      );

      const quantity = Number(submitted.dispatchQuantity);

      if (!Number.isFinite(quantity) || quantity < 0) {
        throw new Error(
          `Invalid dispatch quantity for ${item.productName}.`
        );
      }

      const remaining = approved - alreadyDispatched;

      if (quantity > remaining) {
        throw new Error(
          `You can dispatch only ${remaining} more ${
            item.unit || "units"
          } of ${item.productName}.`
        );
      }

      updatedItems.push({
        ...item,
        dispatchedQuantity: alreadyDispatched + quantity,
      });

      if (quantity > 0) {
        operations.push({
          productId: item.productId,
          productName: item.productName,
          csnNumber: item.csnNumber || "",
          unit: item.unit || "Piece",
          quantity,

          warehouseRef: doc(
            db,
            "inventory",
            `warehouse_${item.productId}`
          ),

          counterRef: doc(
            db,
            "inventory",
            `counter_${requestData.counterId}_${item.productId}`
          ),
        });
      }
    }

    if (operations.length === 0) {
      throw new Error("Enter at least one dispatch quantity.");
    }

    // ==========================================
    // 3. READ WAREHOUSE INVENTORY
    // ==========================================

    const warehouseSnapshots = [];

    for (const operation of operations) {
      const snapshot = await transaction.get(
        operation.warehouseRef
      );

      if (!snapshot.exists()) {
        throw new Error(
          `Warehouse inventory not found for ${operation.productName}.`
        );
      }

      warehouseSnapshots.push({
        ...operation,
        warehouseSnapshot: snapshot,
      });
    }

    // ==========================================
    // 4. READ COUNTER INVENTORY
    // ==========================================

    const inventoryOperations = [];

    for (const operation of warehouseSnapshots) {
      const snapshot = await transaction.get(
        operation.counterRef
      );

      inventoryOperations.push({
        ...operation,
        counterSnapshot: snapshot,
      });
    }

    // ==========================================
    // 5. VALIDATE INVENTORY
    // ==========================================

    for (const operation of inventoryOperations) {
      const warehouseData = operation.warehouseSnapshot.data();

      if (
        warehouseData.locationType !== "warehouse" ||
        warehouseData.productId !== operation.productId
      ) {
        throw new Error(
          `Invalid warehouse inventory for ${operation.productName}.`
        );
      }

      const available = Number(
        warehouseData.availableQuantity || 0
      );

      const reserved = Number(
        warehouseData.reservedQuantity || 0
      );

      if (
        operation.quantity > available ||
        operation.quantity > reserved
      ) {
        throw new Error(
          `Insufficient available or reserved warehouse stock for ${operation.productName}. Available: ${available}, Reserved: ${reserved}.`
        );
      }

      if (operation.counterSnapshot.exists()) {
        const counterData = operation.counterSnapshot.data();

        if (
          counterData.locationType !== "counter" ||
          counterData.counterId !== requestData.counterId ||
          counterData.productId !== operation.productId
        ) {
          throw new Error(
            `Counter inventory mismatch for ${operation.productName}.`
          );
        }
      }
    }

    // ==========================================
    // 6. UPDATE WAREHOUSE AND COUNTER INVENTORY
    // ==========================================

    for (const operation of inventoryOperations) {
      const warehouseData = operation.warehouseSnapshot.data();

      const warehouseAvailable = Number(
        warehouseData.availableQuantity || 0
      );

      const warehouseReserved = Number(
        warehouseData.reservedQuantity || 0
      );

      const warehouseNewQuantity =
        warehouseAvailable - operation.quantity;

      const warehouseNewReserved =
        warehouseReserved - operation.quantity;

      // Deduct dispatched stock from warehouse.
      transaction.update(operation.warehouseRef, {
        availableQuantity: warehouseNewQuantity,
        reservedQuantity: warehouseNewReserved,
        updatedAt: serverTimestamp(),
      });

      // Create counter inventory with zero stock if missing.
      // Do not add dispatched stock here.
      if (!operation.counterSnapshot.exists()) {
        transaction.set(operation.counterRef, {
          productId: operation.productId,
          productName: operation.productName,
          csnNumber: operation.csnNumber,

          locationType: "counter",

          floorId: requestData.floorId,
          floorName: requestData.floorName || "",

          counterId: requestData.counterId,
          counterName: requestData.counterName || "",

          availableQuantity: 0,
          reservedQuantity: 0,
          lowStockLimit: 10,

          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    // ==========================================
    // 7. CREATE DISPATCH STOCK MOVEMENTS
    // ==========================================

    for (const operation of inventoryOperations) {
      const movementRef = doc(
        collection(db, "stockMovements")
      );

      transaction.set(movementRef, {
        dispatchId,
        requestId,

        productId: operation.productId,
        productName: operation.productName,
        csnNumber: operation.csnNumber,
        unit: operation.unit,

        movementType: "DISPATCH_OUT",
        locationType: "warehouse",

        sourceType: "warehouse",
        destinationType: "counter",

        floorId: requestData.floorId,
        floorName: requestData.floorName || "",

        counterId: requestData.counterId,
        counterName: requestData.counterName || "",

        quantity: operation.quantity,

        performedBy: currentUser.uid,
        remarks: String(dispatchRemarks).trim(),

        createdAt: serverTimestamp(),
      });
    }

    // ==========================================
    // 8. DETERMINE DISPATCH STATUS
    // ==========================================

    const allDispatched = updatedItems.every(
      (item) =>
        Number(item.dispatchedQuantity || 0) >=
        Number(item.approvedQuantity || 0)
    );

    const anyDispatched = updatedItems.some(
      (item) => Number(item.dispatchedQuantity || 0) > 0
    );

    const newStatus = allDispatched
      ? "dispatched"
      : anyDispatched
        ? "partiallyDispatched"
        : requestData.status;

    // ==========================================
    // 9. UPDATE ORDER REQUEST
    // ==========================================

    transaction.update(requestRef, {
      items: updatedItems,
      status: newStatus,
      dispatchId,
      dispatchedBy: currentUser.uid,
      dispatchRemarks: String(dispatchRemarks).trim(),
      lastDispatchedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // ==========================================
    // 10. PREPARE NOTIFICATION
    // ==========================================

    notificationData = {
      recipientId: requestData.requestedBy,

      title:
        newStatus === "dispatched"
          ? "Stock Dispatched Successfully"
          : "Stock Partially Dispatched",

      message:
        newStatus === "dispatched"
          ? "Your approved stock has been dispatched. Please confirm receipt."
          : "Some of your approved stock has been dispatched. Please check your orders.",

      type: newStatus,

      requestId,
      orderNumber: requestData.orderNumber || requestId,
      dispatchId,
    };
  });

  // ==========================================
  // 11. SEND NOTIFICATION AFTER TRANSACTION
  // ==========================================

  if (notificationData) {
    await sendDispatchNotificationSafely(notificationData);
  }

  return dispatchId;
};

