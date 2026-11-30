import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";

import * as XLSX from "xlsx";

import {
  createProduct,
  getProducts,
  updateProduct,
  toggleProductStatus,
} from "../services/productService";

import "../styles/Products.css";

const initialForm = {
  csnNumber: "",
  productName: "",
  description: "",
  price: "",
  unit: "Piece",
};

export default function Products() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(initialForm);

  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  // Load products from Firestore
  const loadProducts = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await getProducts();
      setProducts(data);
    } catch (err) {
      console.error("Load products error:", err);
      setError(err.message || "Failed to load products.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  // Handle input changes
  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  // Reset form
  const resetForm = () => {
    setForm(initialForm);
    setEditingId(null);
  };

  // Create or update product
  const handleSubmit = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (
      !form.csnNumber.trim() ||
      !form.productName.trim() ||
      form.price === "" ||
      !form.unit
    ) {
      setError("Please fill all required fields.");
      return;
    }

    const price = Number(form.price);

    if (!Number.isFinite(price) || price < 0) {
      setError("Please enter a valid product price.");
      return;
    }

    try {
      setLoading(true);

      const productData = {
        ...form,
        price,
      };

      if (editingId) {
        await updateProduct(editingId, productData);

        setSuccess("Product updated successfully.");
      } else {
        await createProduct(productData);

        setSuccess("Product created successfully.");
      }

      resetForm();

      await loadProducts();
    } catch (err) {
      console.error("Product submit error:", err);

      setError(err.message || "Failed to save product.");
    } finally {
      setLoading(false);
    }
  };

  // Edit product
  const handleEdit = (product) => {
    setEditingId(product.id);

    setForm({
      csnNumber: product.csnNumber || "",
      productName: product.productName || "",
      description: product.description || "",
      price: String(product.price ?? ""),
      unit: product.unit || "Piece",
    });

    setError("");
    setSuccess("");

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  };

  // Activate / deactivate product
  const handleToggleStatus = async (product) => {
    try {
      setError("");
      setSuccess("");

      setLoading(true);

      await toggleProductStatus(
        product.id,
        product.isActive
      );

      setSuccess(
        product.isActive
          ? "Product deactivated successfully."
          : "Product activated successfully."
      );

      await loadProducts();
    } catch (err) {
      console.error("Product status error:", err);

      setError(err.message || "Failed to update product status.");
    } finally {
      setLoading(false);
    }
  };

  // Search products
  const filteredProducts = useMemo(() => {
    const value = search.trim().toLowerCase();

    if (!value) return products;

    return products.filter((product) =>
      [
        product.csnNumber,
        product.productName,
        product.description,
      ].some((field) =>
        String(field || "").toLowerCase().includes(value)
      )
    );
  }, [products, search]);

  // Calculate product counts
  const activeProducts = products.filter(
    (product) => product.isActive
  ).length;

  const inactiveProducts = products.filter(
    (product) => !product.isActive
  ).length;


  // ==========================================
  // IMPORT PRODUCTS FROM EXCEL
  // ==========================================

  const normalizeHeader = (value) =>
    String(value || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const getExcelValue = (row, aliases) => {
    const normalizedRow = {};

    Object.entries(row).forEach(([key, value]) => {
      normalizedRow[normalizeHeader(key)] = value;
    });

    for (const alias of aliases) {
      const key = normalizeHeader(alias);

      if (normalizedRow[key] !== undefined) {
        return normalizedRow[key];
      }
    }

    return "";
  };

  const handleExcelImport = async (event) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again
    event.target.value = "";

    if (!file) return;

    setError("");
    setSuccess("");

    try {
      setImporting(true);

      // Read Excel file
      const buffer = await file.arrayBuffer();

      const workbook = XLSX.read(buffer, {
        type: "array",
      });

      const firstSheetName = workbook.SheetNames[0];

      if (!firstSheetName) {
        throw new Error("Excel file does not contain a worksheet.");
      }

      const worksheet = workbook.Sheets[firstSheetName];

      const rows = XLSX.utils.sheet_to_json(worksheet, {
        defval: "",
        raw: false,
      });

      if (!rows.length) {
        throw new Error("No product records found in the Excel file.");
      }



      const validProducts = [];
      const validationErrors = [];
      const skippedProducts = [];

      // Create a set of existing product combinations
      const existingProductKeys = new Set(
        products.map((product) =>
          [
            String(product.csnNumber || "").trim().toLowerCase(),
            String(product.productName || "").trim().toLowerCase(),
            Number(product.price || 0).toFixed(2),
          ].join("|")
        )
      );

      // Also prevent duplicates within the same Excel file
      const importedProductKeys = new Set();

      rows.forEach((row, index) => {
        const rowNumber = index + 2;

        const csnNumber = String(
          getExcelValue(row, [
            "CSN Number",
            "HSN Number",
            "CSN",
            "HSN",
          ])
        ).trim();

        const productName = String(
          getExcelValue(row, ["Product Name", "Name"])
        ).trim();

        const priceValue = getExcelValue(row, ["Price"]);

        const unit =
          String(getExcelValue(row, ["Unit"])).trim() || "Piece";

        const description = String(
          getExcelValue(row, ["Description"])
        ).trim();

        const price = Number(priceValue);

        if (!csnNumber || !productName || priceValue === "") {
          validationErrors.push(
            `Row ${rowNumber}: HSN Number, Product Name and Price are required.`
          );
          return;
        }

        if (!Number.isFinite(price) || price < 0) {
          validationErrors.push(
            `Row ${rowNumber}: Invalid product price.`
          );
          return;
        }

        const productKey = [
          csnNumber.toLowerCase(),
          productName.toLowerCase(),
          price.toFixed(2),
        ].join("|");

        // Check existing Firestore products
        if (existingProductKeys.has(productKey)) {
          skippedProducts.push(
            `Row ${rowNumber}: ${productName} already exists.`
          );
          return;
        }

        // Check duplicates inside the Excel file
        if (importedProductKeys.has(productKey)) {
          skippedProducts.push(
            `Row ${rowNumber}: ${productName} is duplicated in Excel.`
          );
          return;
        }

        importedProductKeys.add(productKey);

        validProducts.push({
          csnNumber,
          productName,
          description,
          price,
          unit,
        });
      });

      // Do not import if any row is invalid
      if (validationErrors.length > 0) {
        throw new Error(
          `Please correct these Excel errors:\n\n${validationErrors
            .slice(0, 10)
            .join("\n")}${validationErrors.length > 10
              ? `\nAnd ${validationErrors.length - 10} more errors.`
              : ""
          }`
        );
      }

      if (!validProducts.length) {
        throw new Error("No valid products available to import.");
      }

      // Save products into Firestore
      let importedCount = 0;

      for (const product of validProducts) {
        await createProduct(product);
        importedCount++;
      }

      await loadProducts();

      setSuccess(
        `Import completed! ${importedCount} products added and ${skippedProducts.length} duplicates skipped.`
      );

    } catch (err) {
      console.error("Excel import error:", err);

      setError(
        err.message || "Failed to import Excel file."
      );

    } finally {
      setImporting(false);
    }
  };


  return (
    <div className="products-page">

      {/* Header */}
      <div className="products-header">
        <div>
          <h1>Product Management</h1>
          <p>Add and manage your inventory products.</p>
        </div>

        <span className="products-count">
          Total Products: {products.length}
        </span>
      </div>

      {/* Product Summary */}
      <div className="product-summary">

        <div className="summary-card">
          <h3>Total Products</h3>
          <h2>{products.length}</h2>
        </div>

        <div className="summary-card">
          <h3>Active Products</h3>
          <h2>{activeProducts}</h2>
        </div>

        <div className="summary-card">
          <h3>Inactive Products</h3>
          <h2>{inactiveProducts}</h2>
        </div>

      </div>

      {/* Error Message */}
      {error && (
        <div className="product-message error">
          {error}
        </div>
      )}

      {/* Success Message */}
      {success && (
        <div className="product-message success">
          {success}
        </div>
      )}

      {/* Product Form */}
      <div className="product-form-card">

        <div className="product-form-heading">
          <h2>
            {editingId ? "Edit Product" : "Add New Product"}
          </h2>

          {!editingId && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xls,.xlsx"
                onChange={handleExcelImport}
                style={{ display: "none" }}
              />

              <button
                type="button"
                className="import-excel-btn"
                disabled={importing || loading}
                onClick={() => fileInputRef.current?.click()}
              >
                {importing ? "Importing..." : "Import Excel"}
              </button>
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit}>

          <div className="product-form-grid">

            {/* CSN Number */}
            <div className="form-group">
              <label>HSN Number *</label>

              <input
                type="text"
                name="csnNumber"
                placeholder="Example: HSN1001"
                value={form.csnNumber}
                onChange={handleChange}
                required
              />
            </div>

            {/* Product Name */}
            <div className="form-group">
              <label>Product Name *</label>

              <input
                type="text"
                name="productName"
                placeholder="Enter product name"
                value={form.productName}
                onChange={handleChange}
                required
              />
            </div>

            {/* Price */}
            <div className="form-group">
              <label>Price (₹) *</label>

              <input
                type="number"
                name="price"
                placeholder="Enter product price"
                min="0"
                step="0.01"
                value={form.price}
                onChange={handleChange}
                required
              />
            </div>

            {/* Unit */}
            <div className="form-group">
              <label>Unit *</label>

              <select
                name="unit"
                value={form.unit}
                onChange={handleChange}
                required
              >
                <option value="Piece">Number</option>
                {/* <option value="Packet">Packet</option>
                <option value="Box">Box</option>
                <option value="Bottle">Bottle</option>
                <option value="Kg">Kg</option>
                <option value="Gram">Gram</option>
                <option value="Litre">Litre</option>
                <option value="Carton">Carton</option> */}
              </select>
            </div>

            {/* Description */}
            {/* <div className="form-group full-width">
              <label>Description</label>

              <textarea
                name="description"
                placeholder="Enter product description"
                value={form.description}
                onChange={handleChange}
                rows="3"
              />
            </div> */}

          </div>

          {/* Form Buttons */}
          <div className="product-form-actions">

            <button
              type="submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : editingId
                  ? "Update Product"
                  : "Create Product"}
            </button>

            {editingId && (
              <button
                type="button"
                className="cancel-btn"
                onClick={resetForm}
              >
                Cancel
              </button>
            )}

          </div>

        </form>
      </div>

      {/* Product List */}
      <div className="product-table-card">

        <div className="product-list-header">

          <h2>Product List</h2>

          <input
            type="text"
            placeholder="Search by HSN or product name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

        </div>

        {loading && products.length === 0 ? (
          <p>Loading products...</p>
        ) : filteredProducts.length === 0 ? (
          <p>No products found.</p>
        ) : (

          <div className="table-responsive">

            <table>

              <thead>
                <tr>
                  <th>HSN Number</th>
                  <th>Product Name</th>
                  <th>Description</th>
                  <th>Price</th>
                  <th>Unit</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredProducts.map((product) => (

                  <tr key={product.id}>

                    <td>{product.csnNumber}</td>

                    <td>{product.productName}</td>

                    <td>
                      {product.description || "-"}
                    </td>

                    <td>
                      ₹{Number(product.price).toFixed(2)}
                    </td>

                    <td>{product.unit}</td>

                    <td>
                      <span
                        className={
                          product.isActive
                            ? "product-status active"
                            : "product-status inactive"
                        }
                      >
                        {product.isActive
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </td>

                    <td className="product-actions">

                      <button
                        type="button"
                        onClick={() => handleEdit(product)}
                        disabled={loading}
                      >
                        Edit
                      </button>

                      <button
                        type="button"
                        className={
                          product.isActive
                            ? "deactivate-btn"
                            : "activate-btn"
                        }
                        onClick={() =>
                          handleToggleStatus(product)
                        }
                        disabled={loading}
                      >
                        {product.isActive
                          ? "Deactivate"
                          : "Activate"}
                      </button>

                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        )}

      </div>

    </div>
  );
}
