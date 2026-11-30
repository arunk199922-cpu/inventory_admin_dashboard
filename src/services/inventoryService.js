
import {
  collection,
  addDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';

import { db } from '../firebase';

// ==============================
// FLOOR MANAGEMENT
// ==============================

export const createFloor = async (floorName, floorNumber) => {
  return await addDoc(collection(db, 'floors'), {
    floorName,
    floorNumber: Number(floorNumber),
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const getFloors = async () => {
  const snapshot = await getDocs(collection(db, 'floors'));

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data(),
  }));
};

export const updateFloor = async (id, data) => {
  return await updateDoc(doc(db, 'floors', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

export const deleteFloor = async (id) => {
  return await deleteDoc(doc(db, 'floors', id));
};

// ==============================
// COUNTER MANAGEMENT
// ==============================

export const createCounter = async (
  counterName,
  floorId,
  location = ''
) => {
  return await addDoc(collection(db, 'counters'), {
    counterName,
    floorId,
    location,
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const getCounters = async (floorId = null) => {
  let counterQuery = collection(db, 'counters');

  if (floorId) {
    counterQuery = query(
      collection(db, 'counters'),
      where('floorId', '==', floorId)
    );
  }

  const snapshot = await getDocs(counterQuery);

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data(),
  }));
};

export const deleteCounter = async (id) => {
  return await deleteDoc(doc(db, 'counters', id));
};

// ==============================
// PRODUCT MANAGEMENT
// ==============================

export const createProduct = async (productData) => {
  return await addDoc(collection(db, 'products'), {
    csnNumber: productData.csnNumber.trim(),
    productName: productData.productName.trim(),
    description: productData.description || '',
    price: Number(productData.price),
    unit: productData.unit || 'Piece',
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
};

export const getProducts = async () => {
  const snapshot = await getDocs(collection(db, 'products'));

  return snapshot.docs.map(item => ({
    id: item.id,
    ...item.data(),
  }));
};

export const updateProduct = async (id, data) => {
  return await updateDoc(doc(db, 'products', id), {
    ...data,
    updatedAt: serverTimestamp(),
  });
};

export const deleteProduct = async (id) => {
  return await updateDoc(doc(db, 'products', id), {
    isActive: false,
    updatedAt: serverTimestamp(),
  });
};
