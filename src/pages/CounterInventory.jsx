
import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";

import { getProducts } from "../services/productService";
import { getFloors } from "../services/floorService";
import { getCounters } from "../services/counterService";

import { transferWarehouseToCounter } from "../services/warehouseService";

import {
  getCounterInventory,
  getCounterStockMovements,
  updateCounterInventory
} from "../services/counterInventoryService";
import { getCounterSessionHistory } from "../services/counterSessionHistoryService";


import "../styles/CounterInventory.css";

const getDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getSessionDateValue = (value) => {
  if (!value) return "";
  const date = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : getDateInputValue(date);
};

const formatSessionDateTime = (value) => {
  if (!value) return "";
  const date = value?.toDate ? value.toDate() : new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("en-IN");
};

const createInitialForm = () => ({
  productId: "",
  floorId: "",
  counterId: "",
  quantity: "",
  lowStockLimit: "10",
  reason: "Warehouse stock transfer",
  transferDate: getDateInputValue(new Date()),
});

export default function CounterInventory() {
  const [products, setProducts] = useState([]);
  const [floors, setFloors] = useState([]);
  const [counters, setCounters] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [movements, setMovements] = useState([]);
  const [sessions, setSessions] = useState([]);

  const [form, setForm] = useState(createInitialForm);
  const [search, setSearch] = useState("");
  const [reportFromDate, setReportFromDate] = useState("");
  const [reportToDate, setReportToDate] = useState("");
  const [reportFloorId, setReportFloorId] = useState("");
  const [reportCounterId, setReportCounterId] = useState("");

  const [loading, setLoading] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [editingItem, setEditingItem] = useState(null);

  const [stockTowerId, setStockTowerId] = useState("");
  const [stockFloorId, setStockFloorId] = useState("");
  const [stockCounterId, setStockCounterId] = useState("");

  const [editForm, setEditForm] = useState({
    price: "",
    availableQuantity: "",
    lowStockLimit: "",
  });

  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        productData,
        floorData,
        counterData,
        inventoryData,
        movementData,
        sessionData,
      ] = await Promise.all([
        getProducts(),
        getFloors(),
        getCounters(),
        getCounterInventory(),
        getCounterStockMovements(),
        getCounterSessionHistory(),
      ]);

      setProducts(productData);
      setFloors(floorData);
      setCounters(counterData);
      setInventory(inventoryData);
      setMovements(movementData);
      setSessions(sessionData);
    } catch (err) {
      console.error("Counter inventory loading error:", err);
      setError(err.message || "Failed to load counter inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedFloor = floors.find(
    (floor) => floor.id === form.floorId
  );

  const selectedCounter = counters.find(
    (counter) => counter.id === form.counterId
  );

  const selectedProduct = products.find(
    (product) => product.id === form.productId
  );

  const availableCounters = useMemo(() => {
    return counters.filter(
      (counter) =>
        counter.floorId === form.floorId &&
        counter.isActive
    );
  }, [counters, form.floorId]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setForm((previous) => {
      const updated = {
        ...previous,
        [name]: value,
      };

      if (name === "floorId") {
        updated.counterId = "";
      }

      return updated;
    });
  };

  const handleTransfer = async (e) => {
    e.preventDefault();

    setError("");
    setSuccess("");

    if (!selectedProduct || !selectedFloor || !selectedCounter) {
      setError("Please select a product, floor and counter.");
      return;
    }

    try {
      setLoading(true);

      await transferWarehouseToCounter({
        product: selectedProduct,
        floor: selectedFloor,
        counter: selectedCounter,
        quantity: form.quantity,
        lowStockLimit: form.lowStockLimit,
        reason: form.reason,
        transferDate: form.transferDate,
      });

      setSuccess(
        `${form.quantity} ${selectedProduct.unit} transferred successfully to ${selectedCounter.counterName}.`
      );

      setForm(createInitialForm());

      await loadData();
    } catch (err) {
      console.error("Counter stock transfer error:", err);
      setError(err.message || "Failed to transfer stock.");
    } finally {
      setLoading(false);
    }
  };

 

  const totalCounterStock = inventory.length;

  const lowStockCount = inventory.filter(
    (item) =>
      Number(item.availableQuantity || 0) <=
      Number(item.lowStockLimit || 0)
  ).length;

  const activeCounterCount = new Set(
    inventory.map((item) => item.counterId)
  ).size;
  const today = getDateInputValue(new Date());
  const selectedReportFloor = floors.find(
    (floor) => floor.id === reportFloorId
  );
  const selectedReportCounter = counters.find(
    (counter) => counter.id === reportCounterId
  );
  const reportCounters = counters.filter(
    (counter) => !reportFloorId || counter.floorId === reportFloorId
  );

  const getFilteredReportSessions = () =>
    sessions.filter((session) => {
      if (session.status !== "closed") return false;

      const sessionDate = getSessionDateValue(session.startedAt);
      const matchesDate =
        sessionDate >= reportFromDate && sessionDate <= reportToDate;
      const matchesFloor =
        !reportFloorId ||
        session.floorId === reportFloorId ||
        (!session.floorId &&
          session.floorName === selectedReportFloor?.floorName);
      const matchesCounter =
        !reportCounterId ||
        session.counterId === reportCounterId ||
        (!session.counterId &&
          session.counterName === selectedReportCounter?.counterName);

      return matchesDate && matchesFloor && matchesCounter;
    });

  const handleDownloadCounterPdf = async () => {
    setError("");
    setSuccess("");

    if (!reportFromDate || !reportToDate) {
      setError("Select a start and end date for the counter report.");
      return;
    }

    if (reportFromDate > reportToDate) {
      setError("The report start date must be before the end date.");
      return;
    }

    const reportSessions = getFilteredReportSessions();

    if (!reportSessions.length) {
      setError("No closed counter sessions match the selected report filters.");
      return;
    }

    try {
      setExportingReport(true);
      const { downloadCounterSessionPdf } = await import(
        "../services/inventoryPdfService"
      );
      downloadCounterSessionPdf({
        sessions: reportSessions,
        movements,
        fromDate: reportFromDate,
        toDate: reportToDate,
        floorName: selectedReportFloor?.floorName || "All floors",
        counterName: selectedReportCounter?.counterName || "All counters",
      });
      setSuccess(`${reportSessions.length} counter session(s) exported to PDF.`);
    } catch (err) {
      console.error("Counter PDF export error:", err);
      setError(err.message || "Unable to download the counter PDF.");
    } finally {
      setExportingReport(false);
    }
  };

  const handleDownloadCounterExcel = () => {
    setError("");
    setSuccess("");

    if (!reportFromDate || !reportToDate) {
      setError("Select a start and end date for the counter report.");
      return;
    }

    if (reportFromDate > reportToDate) {
      setError("The report start date must be before the end date.");
      return;
    }

    const reportSessions = getFilteredReportSessions();
    if (!reportSessions.length) {
      setError("No closed counter sessions match the selected report filters.");
      return;
    }

    try {
      setExportingExcel(true);
      const rows = [];

      reportSessions.forEach((session) => {
        const sessionFloor =
          floors.find((floor) => floor.id === session.floorId) ||
          floors.find((floor) => floor.floorName === session.floorName);
        const stockRowsByAlias = new Map();
        const stockRows = [];
        const registerStockItem = (item) => {
          const aliases = [
            item.productId ? `product:${item.productId}` : "",
            item.inventoryId ? `inventory:${item.inventoryId}` : "",
          ].filter(Boolean);
          const details = [
            String(item.csnNumber || "").trim().toLowerCase(),
            String(item.productName || "").trim().toLowerCase(),
          ].join("|");
          if (details !== "|") aliases.push(`details:${details}`);

          let row = aliases
            .map((alias) => stockRowsByAlias.get(alias))
            .find(Boolean);
          if (!row) {
            row = {
              productId: item.productId || "",
              inventoryId: item.inventoryId || "",
              productName: item.productName || "Unnamed product",
              openingStock: "",
              closedStock: "",
              openingItem: null,
              closingItem: null,
            };
            stockRows.push(row);
          }

          aliases.forEach((alias) => stockRowsByAlias.set(alias, row));
          row.productId = row.productId || item.productId || "";
          row.inventoryId = row.inventoryId || item.inventoryId || "";
          row.productName = item.productName || row.productName;
          return row;
        };

        (Array.isArray(session.openingStock) ? session.openingStock : [])
          .forEach((item) => {
            const row = registerStockItem(item);
            row.openingStock = Number(
              item.quantity ?? item.availableQuantity ?? 0
            );
            row.openingItem = item;
          });

        (Array.isArray(session.closingStock) ? session.closingStock : [])
          .forEach((item) => {
            const row = registerStockItem(item);
            row.closedStock = Number(
              item.physicalQuantity ??
              item.systemQuantity ??
              item.quantity ??
              0
            );
            row.closingItem = item;
          });

        stockRows.forEach((item) => {
          const product = products.find(
            (entry) => entry.id === item.productId
          );
          const counterItem = inventory.find(
            (entry) =>
              entry.counterId === session.counterId &&
              entry.productId === item.productId
          );
          const priceValue = [
            item.closingItem?.price,
            item.openingItem?.price,
            counterItem?.price,
            product?.price,
          ].find((value) => value !== undefined && value !== null && value !== "");
          const parsedPrice =
            priceValue === undefined ? NaN : Number(priceValue);
          const price = Number.isFinite(parsedPrice) ? parsedPrice : "";
          const totalAmount =
            price === "" || item.closedStock === ""
              ? ""
              : item.closedStock * price;

          rows.push({
            Tower: session.towerName || sessionFloor?.towerName || "Tower A",
            Floor: session.floorName || sessionFloor?.floorName || "-",
            Counter: session.counterName || "Counter",
            "Logged In By": session.activeUserName || "Unknown",
            "Login Time": formatSessionDateTime(session.startedAt),
            "Logout Time": formatSessionDateTime(session.closedAt),
            "Product Name": item.productName,
            "Opening Stock": item.openingStock,
            "Closed Stock": item.closedStock,
            Price: price,
            "Total Amount": totalAmount,
          });
        });
      });

      if (!rows.length) {
        setError("The selected sessions do not contain stock records to export.");
        return;
      }

      const worksheet = XLSX.utils.json_to_sheet(rows);
      worksheet["!cols"] = [
        { wch: 16 },
        { wch: 18 },
        { wch: 20 },
        { wch: 24 },
        { wch: 22 },
        { wch: 22 },
        { wch: 32 },
        { wch: 16 },
        { wch: 16 },
        { wch: 14 },
        { wch: 18 },
      ];
      if (worksheet["!ref"]) {
        worksheet["!autofilter"] = { ref: worksheet["!ref"] };
      }

      const workbook = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(workbook, worksheet, "Counter Sessions");
      const counterName = (selectedReportCounter?.counterName || "All_Counters")
        .replace(/[^a-z0-9_-]/gi, "_");
      XLSX.writeFile(
        workbook,
        `Counter_${counterName}_${reportFromDate}_to_${reportToDate}.xlsx`
      );
      setSuccess(`${reportSessions.length} counter session(s) exported to Excel.`);
    } catch (err) {
      console.error("Counter Excel export error:", err);
      setError(err.message || "Unable to download the counter Excel file.");
    } finally {
      setExportingExcel(false);
    }
  };


  const handleEditCounterItem = (item) => {
    console.log("Editing counter item:", item);
    setEditingItem(item);

    const product = products.find(
      (p) => p.id === item.productId
    );

    setEditForm({
      price: String(item.price ?? product?.price ?? 0),
      availableQuantity: String(item.availableQuantity ?? 0),
      lowStockLimit: String(item.lowStockLimit ?? 10),
    });

    setError("");
    setSuccess("");
  };

   const stockTowerOptions = useMemo(() => {
      const towerMap = new Map();

      floors.forEach((floor) => {
        const towerName = String(floor.towerName || "").trim();

        if (towerName) {
          const towerKey = towerName.toLowerCase();

          if (!towerMap.has(towerKey)) {
            towerMap.set(towerKey, towerName);
          }
        }
      });

      return Array.from(towerMap.entries()).map(([key, name]) => ({
        id: key,
        name,
      }));
    }, [floors]);

    const stockFilteredFloors = useMemo(() => {
      return floors.filter((floor) => {
        if (!stockTowerId) return true;

        return String(floor.towerName || "")
          .trim()
          .toLowerCase() === stockTowerId;
      });
    }, [floors, stockTowerId]);

    const stockFilteredCounters = useMemo(() => {
      return counters.filter((counter) => {
        if (!stockFloorId) return true;

        return counter.floorId === stockFloorId;
      });
    }, [counters, stockFloorId]);

    const filteredInventory = useMemo(() => {
      const value = search.trim().toLowerCase();

      return inventory.filter((item) => {
        const itemFloor = floors.find(
          (floor) => floor.id === item.floorId
        );

        const itemTowerName =
          item.towerName || itemFloor?.towerName || "";

        const matchesTower =
          !stockTowerId ||
          String(itemTowerName).trim().toLowerCase() === stockTowerId;

        const matchesFloor =
          !stockFloorId || item.floorId === stockFloorId;

        const matchesCounter =
          !stockCounterId || item.counterId === stockCounterId;

        const matchesSearch =
          !value ||
          [
            item.csnNumber,
            item.productName,
            item.floorName,
            item.counterName,
          ].some((field) =>
            String(field || "").toLowerCase().includes(value)
          );

        return (
          matchesTower &&
          matchesFloor &&
          matchesCounter &&
          matchesSearch
        );
      });
    }, [
      inventory,
      floors,
      search,
      stockTowerId,
      stockFloorId,
      stockCounterId,
    ]);

  const handleEditFormChange = (e) => {
    const { name, value } = e.target;

    setEditForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSaveCounterItem = async (e) => {
    e.preventDefault();

    if (!editingItem) return;

    const price = Number(editForm.price);
    const availableQuantity = Number(
      editForm.availableQuantity
    );
    const lowStockLimit = Number(editForm.lowStockLimit);

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      !Number.isFinite(availableQuantity) ||
      availableQuantity < 0 ||
      !Number.isFinite(lowStockLimit) ||
      lowStockLimit < 0
    ) {
      setError("Please enter valid price and quantity values.");
      return;
    }

    const reservedQuantity = Number(
      editingItem.reservedQuantity || 0
    );

    if (availableQuantity < reservedQuantity) {
      setError(
        `Available quantity cannot be less than reserved quantity (${reservedQuantity}).`
      );
      return;
    }

    try {
      setLoading(true);
      setError("");
      setSuccess("");

      await updateCounterInventory(editingItem.id, {
        price,
        availableQuantity,
        lowStockLimit,
      });

      setSuccess(
        `Counter stock updated successfully for ${editingItem.productName}.`
      );

      setEditingItem(null);

      await loadData();
    } catch (err) {
      console.error("Counter inventory update error:", err);

      setError(
        err.message || "Failed to update counter inventory."
      );
    } finally {
      setLoading(false);
    }
  };

  function SearchableSelect({
    options,
    value,
    onChange,
    placeholder,
    getOptionLabel,
    disabled = false,
  }) {
    const [searchText, setSearchText] = useState("");
    const [isOpen, setIsOpen] = useState(false);

    const selectedOption = options.find(
      (option) => option.id === value
    );

    const filteredOptions = options.filter((option) =>
      getOptionLabel(option)
        .toLowerCase()
        .includes(searchText.trim().toLowerCase())
    );

    useEffect(() => {
      if (!isOpen) {
        setSearchText("");
      }
    }, [isOpen]);

    const handleSelect = (option) => {
      onChange(option.id);
      setSearchText("");
      setIsOpen(false);
    };

    return (
      <div className="searchable-select">
        <input
          type="text"
          value={
            isOpen
              ? searchText
              : selectedOption
                ? getOptionLabel(selectedOption)
                : ""
          }
          placeholder={placeholder}
          disabled={disabled}
          required={!value}
          autoComplete="off"
          onFocus={() => {
            setSearchText("");
            setIsOpen(true);
          }}
          onChange={(e) => {
            setSearchText(e.target.value);
            setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setIsOpen(false);
            }
          }}
        />

        {isOpen && !disabled && (
          <div className="searchable-select-options">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  className={
                    option.id === value
                      ? "searchable-select-option selected"
                      : "searchable-select-option"
                  }
                  onClick={() => handleSelect(option)}
                >
                  {getOptionLabel(option)}
                </button>
              ))
            ) : (
              <div className="searchable-select-empty">
                No results found
              </div>
            )}
          </div>
        )}
      </div>
    );
  }


  return (
    <div className="counter-inventory-page">

      {/* Header */}
      <div className="counter-inventory-header">
        <div>
          <h1>Floor & Counter Inventory</h1>
          <p>Transfer and monitor stock across your counters.</p>
        </div>

        <button
          type="button"
          onClick={loadData}
          disabled={loading}
        >
          Refresh
        </button>
      </div>

      {/* Messages */}
      {error && (
        <div className="counter-inventory-message error">
          {error}
        </div>
      )}

      {success && (
        <div className="counter-inventory-message success">
          {success}
        </div>
      )}

      {/* Summary */}
      <div className="counter-inventory-summary">

        <div className="counter-inventory-summary-card">
          <h3>Products at Counters</h3>
          <h2>{inventory.length}</h2>
        </div>

        <div className="counter-inventory-summary-card">
          <h3>Total Available Quantity</h3>
          <h2>{totalCounterStock}</h2>
        </div>

        <div className="counter-inventory-summary-card">
          <h3>Active Counters with Stock</h3>
          <h2>{activeCounterCount}</h2>
        </div>

        <div className="counter-inventory-summary-card">
          <h3>Low Stock Items</h3>
          <h2>{lowStockCount}</h2>
        </div>

      </div>

      <div className="counter-inventory-report-card">
        <div>
          <h2>Counter Session Reports</h2>
          <p>
            Export closed session stock details, staff and login/logout times.
          </p>
        </div>

        <div className="counter-inventory-report-filters">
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

          <label>
            Floor
            <select
              value={reportFloorId}
              onChange={(event) => {
                setReportFloorId(event.target.value);
                setReportCounterId("");
              }}
            >
              <option value="">All floors</option>
              {floors.map((floor) => (
                <option key={floor.id} value={floor.id}>
                  {floor.floorName}
                </option>
              ))}
            </select>
          </label>

          <label>
            Counter
            <select
              value={reportCounterId}
              onChange={(event) => setReportCounterId(event.target.value)}
            >
              <option value="">All counters</option>
              {reportCounters.map((counter) => (
                <option key={counter.id} value={counter.id}>
                  {counter.counterName}
                </option>
              ))}
            </select>
          </label>

          <div className="counter-inventory-report-actions">
            <button
              type="button"
              onClick={handleDownloadCounterPdf}
              disabled={loading || exportingReport || exportingExcel}
            >
              {exportingReport ? "Preparing PDF..." : "Download Counter PDF"}
            </button>
            <button
              type="button"
              onClick={handleDownloadCounterExcel}
              disabled={loading || exportingReport || exportingExcel}
            >
              {exportingExcel ? "Preparing Excel..." : "Download Counter Excel"}
            </button>
          </div>
        </div>
      </div>

      {/* Transfer Form */}
      <div className="counter-inventory-form-card">

        <h2>Transfer Warehouse Stock</h2>
        <p>
          Select an earlier date to backdate the transfer record. Stock
          quantities are updated immediately.
        </p>

        <form onSubmit={handleTransfer}>

          <div className="counter-inventory-form-grid">

            <div className="counter-inventory-form-group">
              <label>Select Product *</label>


              <SearchableSelect
                options={products.filter((product) => product.isActive)}
                value={form.productId}
                placeholder="Search product by name..."
                getOptionLabel={(product) =>
                  `${product.productName} - ₹${Number(product.price || 0).toFixed(2)}`
                }
                onChange={(productId) => {
                  setForm((previous) => ({
                    ...previous,
                    productId,
                  }));
                }}
              />

            </div>

            <div className="counter-inventory-form-group">
              <label>Select Floor *</label>


              <SearchableSelect
                options={floors.filter((floor) => floor.isActive)}
                value={form.floorId}
                placeholder="Search tower or floor..."
                getOptionLabel={(floor) =>
                  `${floor.towerName || "Tower A"} - ${floor.floorName} (${floor.floorNumber})`
                }
                onChange={(floorId) => {
                  setForm((previous) => ({
                    ...previous,
                    floorId,
                    counterId: "",
                  }));
                }}
              />

            </div>

            <div className="counter-inventory-form-group">
              <label>Select Counter *</label>

              <select
                name="counterId"
                value={form.counterId}
                onChange={handleChange}
                required
                disabled={!form.floorId}
              >
                <option value="">Select counter</option>

                {availableCounters.map((counter) => (
                  <option
                    key={counter.id}
                    value={counter.id}
                  >
                    {counter.counterName}
                  </option>
                ))}
              </select>
            </div>

            <div className="counter-inventory-form-group">
              <label>Transfer Quantity *</label>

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

            <div className="counter-inventory-form-group">
              <label htmlFor="transferDate">Transfer Date *</label>

              <input
                id="transferDate"
                type="date"
                name="transferDate"
                max={today}
                value={form.transferDate}
                onChange={handleChange}
                required
              />
            </div>

            <div className="counter-inventory-form-group">
              <label>Counter Low Stock Limit *</label>

              <input
                type="number"
                name="lowStockLimit"
                min="0"
                step="0.01"
                value={form.lowStockLimit}
                onChange={handleChange}
                required
              />
            </div>

            <div className="counter-inventory-form-group">
              <label>Reason *</label>

              <input
                type="text"
                name="reason"
                value={form.reason}
                onChange={handleChange}
                placeholder="Enter transfer reason"
                required
              />
            </div>

          </div>

          <div className="counter-inventory-form-actions">
            <button type="submit" disabled={loading}>
              {loading ? "Transferring..." : "Transfer Stock"}
            </button>
          </div>

        </form>
      </div>

      {/* Current Counter Inventory */}
      <div className="counter-inventory-table-card">


        <div className="counter-inventory-list-header">
          <h2>Current Counter Stock</h2>

          <div className="counter-stock-filters">
            {/* Tower Filter */}
            <select
              value={stockTowerId}
              onChange={(e) => {
                setStockTowerId(e.target.value);
                setStockFloorId("");
                setStockCounterId("");
              }}
            >
              <option value="">All Towers</option>

              {stockTowerOptions.map((tower) => (
                <option key={tower.id} value={tower.id}>
                  {tower.name}
                </option>
              ))}
            </select>

            {/* Floor Filter */}
            <select
              value={stockFloorId}
              onChange={(e) => {
                setStockFloorId(e.target.value);
                setStockCounterId("");
              }}
            >
              <option value="">All Floors</option>

              {stockFilteredFloors.map((floor) => (
                <option key={floor.id} value={floor.id}>
                  {floor.floorName}
                </option>
              ))}
            </select>

            {/* Counter Filter */}
            <select
              value={stockCounterId}
              onChange={(e) => setStockCounterId(e.target.value)}
              disabled={!stockFloorId}
            >
              <option value="">All Counters</option>

              {stockFilteredCounters.map((counter) => (
                <option key={counter.id} value={counter.id}>
                  {counter.counterName}
                </option>
              ))}
            </select>

            {/* Search */}
            <input
              type="text"
              placeholder="Search product, CSN..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />

            {/* Reset */}
            <button
              type="button"
              onClick={() => {
                setStockTowerId("");
                setStockFloorId("");
                setStockCounterId("");
                setSearch("");
              }}
            >
              Reset Filters
            </button>
          </div>
        </div>


        {filteredInventory.length === 0 ? (
          <p>No counter inventory found.</p>
        ) : (

          <div className="counter-inventory-table-responsive">
            <table>
              <thead>
                <tr>
                  <th>CSN Number</th>
                  <th>Product</th>
                  <th>Floor</th>
                  <th>Counter</th>
                  <th>Price</th>
                  <th>Available</th>
                  <th>Reserved</th>
                  <th>Low Stock Limit</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>

              <tbody>
                {filteredInventory.map((item) => {
                  const isLow =
                    Number(item.availableQuantity || 0) <=
                    Number(item.lowStockLimit || 0);

                  const product = products.find(
                    (p) => p.id === item.productId
                  );

                  return (
                    <tr key={item.id}>
                      <td>{item.csnNumber}</td>
                      <td>{item.productName}</td>
                      <td>{item.floorName}</td>
                      <td>{item.counterName}</td>
                      <td>
                        ₹{Number(item.price ?? product?.price ?? 0).toFixed(2)}
                      </td>
                      <td>
                        {item.availableQuantity} {product?.unit || ""}
                      </td>
                      <td>{item.reservedQuantity || 0}</td>
                      <td>{item.lowStockLimit}</td>
                      <td>
                        <span
                          className={
                            isLow
                              ? "counter-inventory-status low"
                              : "counter-inventory-status normal"
                          }
                        >
                          {isLow ? "Low Stock" : "In Stock"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => handleEditCounterItem(item)}
                          disabled={loading}
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

        )}
      </div>

      {editingItem && (
        <div
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget && !loading) {
              setEditingItem(null);
            }
          }}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "20px",
            background: "rgba(15, 23, 42, 0.62)",
            overflowY: "auto",
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-counter-stock-title"
            style={{
              width: "min(560px, 100%)",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#ffffff",
              color: "#111827",
              borderRadius: "14px",
              padding: "24px",
              boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "start", gap: "12px", marginBottom: "18px" }}>
              <div>
                <h2 id="edit-counter-stock-title" style={{ margin: "0 0 8px", fontSize: "22px" }}>
                  Edit Counter Stock
                </h2>
                <p style={{ margin: 0, color: "#4b5563" }}>
                  {editingItem.productName} — {editingItem.counterName}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close edit dialog"
                onClick={() => !loading && setEditingItem(null)}
                disabled={loading}
                style={{ border: "0", background: "#f3f4f6", borderRadius: "8px", padding: "8px 12px", cursor: "pointer", fontSize: "18px" }}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveCounterItem}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px" }}>
                <label style={{ display: "grid", gap: "6px", fontWeight: 600 }}>
                  Price (₹) *
                  <input
                    type="number"
                    name="price"
                    min="0"
                    step="0.01"
                    value={editForm.price}
                    onChange={handleEditFormChange}
                    required
                    style={{ boxSizing: "border-box", width: "100%", padding: "11px 12px", border: "1px solid #d1d5db", borderRadius: "8px", font: "inherit", fontWeight: 400 }}
                  />
                </label>

                <label style={{ display: "grid", gap: "6px", fontWeight: 600 }}>
                  Available Quantity *
                  <input
                    type="number"
                    name="availableQuantity"
                    min="0"
                    step="0.01"
                    value={editForm.availableQuantity}
                    onChange={handleEditFormChange}
                    required
                    style={{ boxSizing: "border-box", width: "100%", padding: "11px 12px", border: "1px solid #d1d5db", borderRadius: "8px", font: "inherit", fontWeight: 400 }}
                  />
                </label>

                <label style={{ display: "grid", gap: "6px", fontWeight: 600 }}>
                  Low Stock Limit *
                  <input
                    type="number"
                    name="lowStockLimit"
                    min="0"
                    step="0.01"
                    value={editForm.lowStockLimit}
                    onChange={handleEditFormChange}
                    required
                    style={{ boxSizing: "border-box", width: "100%", padding: "11px 12px", border: "1px solid #d1d5db", borderRadius: "8px", font: "inherit", fontWeight: 400 }}
                  />
                </label>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", gap: "10px", marginTop: "22px" }}>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  disabled={loading}
                  style={{ padding: "10px 18px", border: "1px solid #d1d5db", borderRadius: "8px", background: "#ffffff", cursor: "pointer" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  style={{ padding: "10px 18px", border: "0", borderRadius: "8px", background: "#2563eb", color: "#ffffff", cursor: "pointer", fontWeight: 600 }}
                >
                  {loading ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* Transfer History */}
      <div className="counter-inventory-table-card">

        <h2>Counter Transfer History</h2>

        {movements.length === 0 ? (
          <p>No counter transfers found.</p>
        ) : (

          <div className="counter-inventory-table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Product</th>
                  <th>Floor</th>
                  <th>Counter</th>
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

                    <td>{movement.productName}</td>
                    <td>{movement.floorName}</td>
                    <td>{movement.counterName}</td>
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
