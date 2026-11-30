import {
  collection,
  addDoc,
  getDocs,
  getDoc,
  doc,
  updateDoc,
  query,
  where,
  serverTimestamp,
} from "firebase/firestore";

import { db } from "../firebase/firebase";

const productsCollection = collection(db, "products");

// Normalize values for duplicate comparison
const normalizeCSN = (value) =>
  String(value || "").trim().toUpperCase();

const normalizeName = (value) =>
  String(value || "").trim().toLowerCase();

// Check duplicate using HSN + Product Name + Price
const checkDuplicateProduct = async (
  csnNumber,
  productName,
  price,
  excludeId = null
) => {
  const q = query(
    productsCollection,
    where("csnNumber", "==", normalizeCSN(csnNumber))
  );

  const snapshot = await getDocs(q);

  return snapshot.docs.some((item) => {
    if (item.id === excludeId) return false;

    const existingProduct = item.data();

    const sameHSN =
      normalizeCSN(existingProduct.csnNumber) ===
      normalizeCSN(csnNumber);

    const sameName =
      normalizeName(existingProduct.productName) ===
      normalizeName(productName);

    const samePrice =
      Number(existingProduct.price) === Number(price);

    // Duplicate only when all three fields match
    return sameHSN && sameName && samePrice;
  });
};

// Create product
export const createProduct = async (productData) => {
  try {
    const csn = normalizeCSN(productData.csnNumber);
    const name = String(productData.productName || "").trim();
    const numericPrice = Number(productData.price);

    if (!csn || !name || !productData.unit) {
      throw new Error("Please enter all required fields.");
    }

    if (
      productData.price === "" ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0
    ) {
      throw new Error("Please enter a valid price.");
    }

    const duplicate = await checkDuplicateProduct(
      csn,
      name,
      numericPrice
    );

    if (duplicate) {
      throw new Error(
        "This product already exists with the same HSN number, product name and price."
      );
    }

    const docRef = await addDoc(productsCollection, {
      csnNumber: csn,
      productName: name,
      description: String(productData.description || "").trim(),
      price: numericPrice,
      unit: productData.unit,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    return docRef.id;
  } catch (error) {
    console.error("Create product error:", error);
    throw error;
  }
};

// Get products
export const getProducts = async () => {
  const snapshot = await getDocs(productsCollection);

  return snapshot.docs
    .map((item) => ({
      id: item.id,
      ...item.data(),
    }))
    .sort((a, b) =>
      (a.productName || "").localeCompare(b.productName || "")
    );
};

// Update product
export const updateProduct = async (id, productData) => {
  const csn = normalizeCSN(productData.csnNumber);
  const name = String(productData.productName || "").trim();
  const numericPrice = Number(productData.price);

  if (!csn || !name || !productData.unit) {
    throw new Error("Please enter all required fields.");
  }

  if (
    productData.price === "" ||
    !Number.isFinite(numericPrice) ||
    numericPrice < 0
  ) {
    throw new Error("Please enter a valid price.");
  }

  const productRef = doc(db, "products", id);
  const productSnapshot = await getDoc(productRef);

  if (!productSnapshot.exists()) {
    throw new Error("Product not found.");
  }

  const duplicate = await checkDuplicateProduct(
    csn,
    name,
    numericPrice,
    id
  );

  if (duplicate) {
    throw new Error(
      "Another product already exists with the same HSN number, product name and price."
    );
  }

  await updateDoc(productRef, {
    csnNumber: csn,
    productName: name,
    description: String(productData.description || "").trim(),
    price: numericPrice,
    unit: productData.unit,
    updatedAt: serverTimestamp(),
  });
};

// Activate / deactivate product
export const toggleProductStatus = async (id, isActive) => {
  await updateDoc(doc(db, "products", id), {
    isActive: !isActive,
    updatedAt: serverTimestamp(),
  });
};
