import {
  collection,
  onSnapshot,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

// Subscribe to the collections used by the Admin Dashboard.
// This uses Firestore's free real-time listener; no Cloud Functions required.
export const subscribeToAdminDashboard = (onData, onError) => {
  const state = {
    floors: [],
    counters: [],
    products: [],
    users: [],
    inventory: [],
    orderRequests: [],
  };

  const unsubscribers = [];
  let hasInitialData = 0;
  const collectionNames = Object.keys(state);

  const publish = () => {
    const activeFloors = state.floors.filter((item) => item.isActive !== false);
    const activeCounters = state.counters.filter((item) => item.isActive !== false);
    const activeProducts = state.products.filter((item) => item.isActive !== false);
    const activeUsers = state.users.filter(
      (item) => item.role === "user" && item.isActive !== false
    );

    const warehouseItems = state.inventory.filter(
      (item) => item.locationType === "warehouse"
    );

    const pendingRequests = state.orderRequests.filter(
      (item) => item.status === "pending"
    );

    const underReviewRequests = state.orderRequests.filter(
      (item) => item.status === "underReview"
    );

    const awaitingDispatch = state.orderRequests.filter((item) =>
      ["approved", "partiallyApproved", "partiallyDispatched"].includes(item.status)
    );

    const lowStockItems = warehouseItems.filter((item) => {
      const quantity = Number(item.availableQuantity || 0);
      const limit = Number(item.lowStockLimit || 0);
      return limit > 0 && quantity <= limit;
    });

    const totalWarehouseQuantity = warehouseItems.reduce(
      (total, item) => total + Number(item.availableQuantity || 0),
      0
    );

    const recentRequests = [...state.orderRequests]
      .sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      })
      .slice(0, 6);

    onData({
      summary: {
        floors: activeFloors.length,
        counters: activeCounters.length,
        products: activeProducts.length,
        salesUsers: activeUsers.length,
        warehouseQuantity: totalWarehouseQuantity,
        pendingRequests: pendingRequests.length,
        underReviewRequests: underReviewRequests.length,
        awaitingDispatch: awaitingDispatch.length,
        lowStock: lowStockItems.length,
      },
      pendingRequests: [...pendingRequests].sort((a, b) => {
        const aTime = a.createdAt?.toMillis?.() || 0;
        const bTime = b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      }),
      lowStockItems: lowStockItems.slice(0, 5),
      recentRequests,
      collectionsLoaded: hasInitialData,
      collectionsExpected: collectionNames.length,
    });
  };

  collectionNames.forEach((name) => {
    const unsubscribe = onSnapshot(
      collection(db, name),
      (snapshot) => {
        state[name] = snapshot.docs.map((document) => ({
          id: document.id,
          ...document.data(),
        }));

        hasInitialData += 1;
        publish();
      },
      (error) => {
        console.error(`Admin dashboard ${name} listener error:`, error);
        onError?.(error);
      }
    );

    unsubscribers.push(unsubscribe);
  });

  return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
};
