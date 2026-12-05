import React, {
  useEffect,
  useMemo,
  useState,
  useRef,
} from "react";

import * as XLSX from "xlsx";

import { getProducts } from "../services/productService";

import {
  getWarehouseInventory,
  adjustWarehouseStock,
  getWarehouseMovements,
  importWarehouseStock,
} from "../services/warehouseService";

import "../styles/WarehouseInventory.css";

const initialForm = {
  productId: "",
  movementType: "IN",
  quantity: "",
  lowStockLimit: "10",
  reason: "",
};

const getDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

// ==========================================
// EXCEL HELPERS
// ==========================================
const normalizeHeader = (value) =>
  String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

const normalizeText = (value) =>
  String(value ?? "").trim().toLowerCase();

const normalizeCSN = (value) =>
  String(value ?? "").trim().toUpperCase();

const normalizePrice = (value) => {
  const price = Number(
    String(value ?? "").replace(/,/g, "").trim()
  );

  return Number.isFinite(price) ? price.toFixed(2) : null;
};

const createProductKey = (csnNumber, productName, price) =>
  `${normalizeCSN(csnNumber)}|${normalizeText(productName)}|${normalizePrice(price)}`;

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

export default function WarehouseInventory() {
  const [products, setProducts] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [movements, setMovements] = useState([]);

  const [form, setForm] = useState(initialForm);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [search, setSearch] = useState("");
  const [exportingReport, setExportingReport] = useState(false);
  const [reportFromDate, setReportFromDate] = useState("");
  const [reportToDate, setReportToDate] = useState("");

  const fileInputRef = useRef(null);
  const [importing, setImporting] = useState(false);

  // ==========================================
  // LOAD DATA
  // ==========================================
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [productData, inventoryData, movementData] =
        await Promise.all([
          getProducts(),
          getWarehouseInventory(),
          getWarehouseMovements(),
        ]);

      setProducts(productData);
      setInventory(inventoryData);
      setMovements(movementData);
    } catch (err) {
      console.error("Warehouse loading error:", err);
      setError(err.message || "Failed to load warehouse data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ==========================================
  // FIND PRODUCT BY HSN + NAME + PRICE
  // ==========================================
  const findExcelProduct = (csnNumber, productName, price) => {
    const normalizedCSN = normalizeCSN(csnNumber);
    const normalizedName = normalizeText(productName);
    const normalizedPrice = normalizePrice(price);

    if (!normalizedCSN || !normalizedName || normalizedPrice === null) {
      return {
        product: null,
        error: "HSN Number, Product Name and valid Price are required.",
      };
    }

    const candidates = products.filter((product) => {
      return (
        normalizeCSN(product.csnNumber) === normalizedCSN &&
        normalizeText(product.productName) === normalizedName &&
        normalizePrice(product.price) === normalizedPrice
      );
    });

    if (candidates.length === 1) {
      return { product: candidates[0], error: "" };
    }

    if (candidates.length > 1) {
      return {
        product: null,
        error: `Multiple products match HSN ${csnNumber}, ${productName}, price ${price}. Please remove duplicate product master records.`,
      };
    }

    return {
      product: null,
      error: `Product not found: HSN ${csnNumber}, ${productName}, price ${price}. Add this exact combination in Product Management first.`,
    };
  };

  // ==========================================
  // EXCEL IMPORT
  // ==========================================
  const handleExcelImport = async (event) => {
    const file = event.target.files?.[0];

    // Allow selecting the same file again.
    event.target.value = "";

    if (!file) return;

    setError("");
    setSuccess("");

    try {
      setImporting(true);

      if (!products.length) {
        throw new Error(
          "Products are not loaded. Please refresh and try again."
        );
      }

      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: "array" });
      const sheetName = workbook.SheetNames[0];

      if (!sheetName) {
        throw new Error("No worksheet found in the Excel file.");
      }

      const worksheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(worksheet, {
        defval: "",
        raw: false,
      });

      if (!rows.length) {
        throw new Error("No stock records found in the Excel file.");
      }

      const validationErrors = [];
      const seenExcelKeys = new Set();
      const importItems = [];
      let skippedDuplicateRows = 0;

      rows.forEach((row, index) => {
        const rowNumber = index + 2;

        const csnNumber = String(
          getExcelValue(row, [
            "HSN Number",
            "CSN Number",
            "HSN",
            "CSN",
          ])
        ).trim();

        const productName = String(
          getExcelValue(row, [
            "Product Name",
            "Product",
            "Item Name",
            "Product Description",
          ])
        ).trim();

        const priceValue = getExcelValue(row, [
          "Price",
          "Product Price",
          "Selling Price",
        ]);

        const quantityValue = getExcelValue(row, [
          "Quantity",
          "Available Quantity",
          "Stock Quantity",
        ]);

        const lowStockValue = getExcelValue(row, [
          "Low Stock Limit",
          "Low Stock",
        ]);

        const reasonValue = getExcelValue(row, ["Reason"]);

        if (!csnNumber || !productName || priceValue === "") {
          validationErrors.push(
            `Row ${rowNumber}: HSN Number, Product Name and Price are required.`
          );
          return;
        }

        const price = Number(
          String(priceValue).replace(/,/g, "").trim()
        );

        if (!Number.isFinite(price) || price < 0) {
          validationErrors.push(
            `Row ${rowNumber}: Invalid product price.`
          );
          return;
        }

        if (quantityValue === "") {
          validationErrors.push(
            `Row ${rowNumber}: Quantity is required.`
          );
          return;
        }

        const quantity = Number(
          String(quantityValue).replace(/,/g, "").trim()
        );

        if (!Number.isFinite(quantity) || quantity <= 0) {
          validationErrors.push(
            `Row ${rowNumber}: Quantity must be greater than zero.`
          );
          return;
        }

        let lowStockLimit = 10;

        if (lowStockValue !== "") {
          lowStockLimit = Number(
            String(lowStockValue).replace(/,/g, "").trim()
          );

          if (
            !Number.isFinite(lowStockLimit) ||
            lowStockLimit < 0
          ) {
            validationErrors.push(
              `Row ${rowNumber}: Invalid Low Stock Limit.`
            );
            return;
          }
        }

        const productKey = createProductKey(
          csnNumber,
          productName,
          price
        );

        // Skip the entire repeated row, including its quantity.
        if (seenExcelKeys.has(productKey)) {
          skippedDuplicateRows += 1;
          return;
        }

        const match = findExcelProduct(
          csnNumber,
          productName,
          price
        );

        if (!match.product) {
          validationErrors.push(
            `Row ${rowNumber}: ${match.error}`
          );
          return;
        }

        const product = match.product;

        if (!product.isActive) {
          validationErrors.push(
            `Row ${rowNumber}: ${product.productName} is inactive.`
          );
          return;
        }

        seenExcelKeys.add(productKey);

        importItems.push({
          product,
          quantity,
          lowStockLimit,
          reason:
            String(reasonValue || "").trim() ||
            "Excel stock import",
        });
      });

      // Validate the complete sheet before writing any stock.
      if (validationErrors.length > 0) {
        throw new Error(
          `Please correct these Excel errors before importing:\n\n${validationErrors
            .slice(0, 15)
            .join("\n")}${validationErrors.length > 15
              ? `\nAnd ${validationErrors.length - 15} more errors.`
              : ""
          }`
        );
      }

      if (!importItems.length) {
        throw new Error(
          "No unique valid stock records available to import."
        );
      }

      const result = await importWarehouseStock(importItems);

      // Refresh products, inventory and movement history.
      await loadData();

      setSuccess(
        `Import completed successfully. ${result.importedProducts} unique products imported. ${result.importedQuantity} total quantity added. ${skippedDuplicateRows + result.skippedDuplicates} duplicate Excel rows skipped.`
      );
    } catch (err) {
      console.error("Warehouse Excel import error:", err);
      setError(err.message || "Failed to import warehouse stock.");
    } finally {
      setImporting(false);
    }
  };

  // ==========================================
  // FORM HANDLING
  // ==========================================
  const handleChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    setError("");
    setSuccess("");

    const selectedProduct = products.find(
      (product) => product.id === form.productId
    );

    if (!selectedProduct) {
      setError("Please select a product.");
      return;
    }

    try {
      setLoading(true);

      await adjustWarehouseStock({
        product: selectedProduct,
        quantity: form.quantity,
        movementType: form.movementType,
        reason: form.reason,
        lowStockLimit: form.lowStockLimit,
      });

      setSuccess(
        form.movementType === "IN"
          ? "Stock added successfully."
          : "Stock removed successfully."
      );

      setForm(initialForm);
      await loadData();
    } catch (err) {
      console.error("Stock adjustment error:", err);
      setError(err.message || "Failed to update stock.");
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // INVENTORY DATA
  // ==========================================
  const inventoryMap = useMemo(() => {
    const map = {};

    inventory.forEach((item) => {
      map[item.productId] = item;
    });

    return map;
  }, [inventory]);

  const warehouseProducts = useMemo(() => {
    return products.map((product) => {
      const stock = inventoryMap[product.id];

      return {
        ...product,
        availableQuantity: stock?.availableQuantity ?? 0,
        reservedQuantity: stock?.reservedQuantity ?? 0,
        lowStockLimit: stock?.lowStockLimit ?? 10,
      };
    });
  }, [products, inventoryMap]);

  const filteredProducts = warehouseProducts.filter((product) => {
    const value = search.trim().toLowerCase();

    if (!value) return true;

    return [product.csnNumber, product.productName].some((field) =>
      String(field || "").toLowerCase().includes(value)
    );
  });

  const totalProducts = warehouseProducts.length;

  const lowStockProducts = warehouseProducts.filter(
    (product) =>
      product.availableQuantity <= product.lowStockLimit
  ).length;

  const totalQuantity = inventory.reduce(
    (total, item) =>
      total + Number(item.availableQuantity || 0),
    0
  );
  const today = getDateInputValue(new Date());

  const handleDownloadWarehousePdf = async () => {
    setError("");
    setSuccess("");

    if (!reportFromDate || !reportToDate) {
      setError("Select a start and end date for the warehouse report.");
      return;
    }

    if (reportFromDate > reportToDate) {
      setError("The report start date must be before the end date.");
      return;
    }

    try {
      setExportingReport(true);
      const { downloadWarehouseInventoryPdf } = await import(
        "../services/inventoryPdfService"
      );
      downloadWarehouseInventoryPdf({
        inventory: warehouseProducts,
        movements,
        fromDate: reportFromDate,
        toDate: reportToDate,
      });
      setSuccess("Warehouse inventory PDF downloaded successfully.");
    } catch (err) {
      console.error("Warehouse PDF export error:", err);
      setError(err.message || "Unable to download the warehouse PDF.");
    } finally {
      setExportingReport(false);
    }
  };


  function SearchableProductSelect({
    products,
    value,
    onChange,
  }) {
    const [searchText, setSearchText] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    const selectedProduct = products.find(
      (product) => product.id === value
    );

    const filteredProducts = products.filter((product) => {
      const search = searchText.trim().toLowerCase();

      return [
        product.csnNumber,
        product.productName,
        product.price,
      ].some((field) =>
        String(field ?? "").toLowerCase().includes(search)
      );
    });

    const handleSelect = (product) => {
      onChange(product.id);
      setSearchText("");
      setIsOpen(false);
    };

    return (
      <div className="warehouse-searchable-select">
        <input
          type="text"
          value={
            isOpen
              ? searchText
              : selectedProduct
                ? `${selectedProduct.csnNumber} - ${selectedProduct.productName} - ₹${Number(
                  selectedProduct.price || 0
                ).toFixed(2)}`
                : ""
          }
          placeholder="Search CSN number or product name..."
          autoComplete="off"
          required={!value}
          onFocus={() => {
            setSearchText("");
            setIsOpen(true);
          }}
          onChange={(event) => {
            setSearchText(event.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setIsOpen(false);
            }
          }}
        />

        {isOpen && (
          <div className="warehouse-searchable-options">
            {filteredProducts.length > 0 ? (
              filteredProducts.map((product) => (
                <button
                  type="button"
                  key={product.id}
                  className={
                    product.id === value
                      ? "warehouse-searchable-option selected"
                      : "warehouse-searchable-option"
                  }
                  onClick={() => handleSelect(product)}
                >
                  <span>
                    {product.csnNumber} - {product.productName}
                  </span>

                  <span className="warehouse-searchable-price">
                    ₹{Number(product.price || 0).toFixed(2)}
                  </span>
                </button>
              ))
            ) : (
              <div className="warehouse-searchable-empty">
                No products found
              </div>
            )}
          </div>
        )}
      </div>
    );
  }


  // ==========================================
  // UI
  // ==========================================
  return (
    <div className="warehouse-page">
      <div className="warehouse-header">
        <div>
          <h1>Warehouse Inventory</h1>
          <p>Manage central warehouse stock and stock movements.</p>
        </div>

        <div className="warehouse-header-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xls,.xlsx"
            onChange={handleExcelImport}
            style={{ display: "none" }}
          />

          <button
            type="button"
            className="warehouse-import-btn"
            disabled={importing || loading}
            onClick={() => fileInputRef.current?.click()}
          >
            {importing ? "Importing..." : "Import Excel"}
          </button>

          <button
            type="button"
            onClick={loadData}
            disabled={loading || importing}
            className="warehouse-refresh"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="warehouse-message error">
          <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>
            {error}
          </pre>
        </div>
      )}

      {success && (
        <div className="warehouse-message success">
          {success}
        </div>
      )}

      {/* SUMMARY */}
      <div className="warehouse-summary">
        <div className="warehouse-summary-card">
          <h3>Total Products</h3>
          <h2>{totalProducts}</h2>
        </div>

        <div className="warehouse-summary-card">
          <h3>Total Available Quantity</h3>
          <h2>{totalQuantity}</h2>
        </div>

        <div className="warehouse-summary-card">
          <h3>Low Stock Products</h3>
          <h2>{lowStockProducts}</h2>
        </div>
      </div>

      <div className="warehouse-report-card">
        <div>
          <h2>Warehouse Inventory PDF</h2>
          <p>
            Includes current stock balances and warehouse movements in
            the selected date range.
          </p>
        </div>

        <div className="warehouse-report-controls">
          <label>
            From date
            <input
              type="date"
              value={reportFromDate}
              max={reportToDate || today}
              onChange={(event) => setReportFromDate(event.target.value)}
            />
          </label>

          <label>
            To date
            <input
              type="date"
              value={reportToDate}
              min={reportFromDate || undefined}
              max={today}
              onChange={(event) => setReportToDate(event.target.value)}
            />
          </label>

          <button
            type="button"
            onClick={handleDownloadWarehousePdf}
            disabled={loading || importing || exportingReport}
          >
            {exportingReport ? "Preparing PDF..." : "Download Warehouse PDF"}
          </button>
        </div>
      </div>

      {/* STOCK ADJUSTMENT FORM */}
      <div className="warehouse-form-card">
        <h2>Stock Adjustment</h2>

        <form onSubmit={handleSubmit}>
          <div className="warehouse-form-grid">
            <div className="warehouse-form-group">
              <label>Select Product *</label>


              <SearchableProductSelect
                products={products.filter((product) => product.isActive)}
                value={form.productId}
                onChange={(productId) => {
                  setForm((previous) => ({
                    ...previous,
                    productId,
                  }));
                }}
              />

            </div>

            <div className="warehouse-form-group">
              <label>Movement Type *</label>

              <select
                name="movementType"
                value={form.movementType}
                onChange={handleChange}
                required
              >
                <option value="IN">Stock In (Add)</option>
                <option value="OUT">Stock Out (Remove)</option>
              </select>
            </div>

            <div className="warehouse-form-group">
              <label>Quantity *</label>

              <input
                type="number"
                name="quantity"
                min="0.01"
                step="0.01"
                placeholder="Enter quantity"
                value={form.quantity}
                onChange={handleChange}
                required
              />
            </div>

            <div className="warehouse-form-group">
              <label>Low Stock Alert Limit *</label>

              <input
                type="number"
                name="lowStockLimit"
                min="0"
                step="0.01"
                placeholder="Example: 10"
                value={form.lowStockLimit}
                onChange={handleChange}
                required
              />
            </div>

            <div className="warehouse-form-group full-width">
              <label>Reason *</label>

              <textarea
                name="reason"
                placeholder="Example: New stock received or damaged stock"
                value={form.reason}
                onChange={handleChange}
                rows="3"
                required
              />
            </div>
          </div>

          <div className="warehouse-form-actions">
            <button
              type="submit"
              disabled={loading || importing}
            >
              {loading
                ? "Please wait..."
                : form.movementType === "IN"
                  ? "Add Stock"
                  : "Remove Stock"}
            </button>
          </div>
        </form>
      </div>

      {/* WAREHOUSE INVENTORY TABLE */}
      <div className="warehouse-table-card">
        <div className="warehouse-list-header">
          <h2>Current Warehouse Stock</h2>

          <input
            type="text"
            placeholder="Search HSN or product name..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {loading && products.length === 0 ? (
          <p>Loading inventory...</p>
        ) : filteredProducts.length === 0 ? (
          <p>No products found.</p>
        ) : (
          <div className="warehouse-table-responsive">
            <table>
              <thead>
                <tr>
                  <th>HSN Number</th>
                  <th>Product Name</th>
                  <th>Price</th>
                  <th>Available Quantity</th>
                  <th>Reserved Quantity</th>
                  <th>Low Stock Limit</th>
                  <th>Status</th>
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => {
                  const isLowStock =
                    product.availableQuantity <= product.lowStockLimit;

                  return (
                    <tr key={product.id}>
                      <td>{product.csnNumber}</td>
                      <td>{product.productName}</td>
                      <td>
                        ₹{Number(product.price || 0).toFixed(2)}
                      </td>
                      <td>
                        {product.availableQuantity} {product.unit}
                      </td>
                      <td>{product.reservedQuantity}</td>
                      <td>{product.lowStockLimit}</td>
                      <td>
                        <span
                          className={
                            isLowStock
                              ? "warehouse-status low"
                              : "warehouse-status normal"
                          }
                        >
                          {isLowStock ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* STOCK MOVEMENT HISTORY */}
      <div className="warehouse-table-card">
        <h2>Stock Movement History</h2>

        {movements.length === 0 ? (
          <p>No stock movements found.</p>
        ) : (
          <div className="warehouse-table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Type</th>
                  <th>Quantity</th>
                  <th>Previous Stock</th>
                  <th>New Stock</th>
                  <th>Reason</th>
                </tr>
              </thead>

              <tbody>
                {movements.map((movement) => (
                  <tr key={movement.id}>
                    <td>
                      {(movement.transferDate || movement.createdAt)?.toDate
                        ? (movement.transferDate || movement.createdAt)
                          .toDate()
                          .toLocaleString("en-IN")
                        : "Pending"}
                    </td>

                    <td>
                      {movement.productName}
                      {movement.price !== undefined &&
                        ` (₹${Number(movement.price).toFixed(2)})`}
                    </td>

                    <td>
                      <span
                        className={
                          ["IN", "TRANSFER_IN"].includes(
                            movement.movementType
                          )
                            ? "warehouse-status normal"
                            : "warehouse-status low"
                        }
                      >
                        {movement.movementType === "IN"
                          ? "Stock In"
                          : movement.movementType === "OUT"
                            ? "Stock Out"
                            : movement.movementType === "TRANSFER_OUT"
                              ? "Transfer Out"
                              : movement.movementType === "TRANSFER_IN"
                                ? "Transfer In"
                                : movement.movementType}
                      </span>
                    </td>

                    <td>{movement.quantity}</td>
                    <td>{movement.previousQuantity}</td>
                    <td>{movement.newQuantity}</td>
                    <td>{movement.reason}</td>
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
