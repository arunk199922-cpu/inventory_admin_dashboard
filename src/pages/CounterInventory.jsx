
import React, { useEffect, useMemo, useState } from "react";

import { getProducts } from "../services/productService";
import { getFloors } from "../services/floorService";
import { getCounters } from "../services/counterService";

import { transferWarehouseToCounter } from "../services/warehouseService";

import {
  getCounterInventory,
  getCounterStockMovements,
} from "../services/counterInventoryService";

import "../styles/CounterInventory.css";

const getDateInputValue = (date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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

  const [form, setForm] = useState(createInitialForm);
  const [search, setSearch] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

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
      ] = await Promise.all([
        getProducts(),
        getFloors(),
        getCounters(),
        getCounterInventory(),
        getCounterStockMovements(),
      ]);

      setProducts(productData);
      setFloors(floorData);
      setCounters(counterData);
      setInventory(inventoryData);
      setMovements(movementData);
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

  const filteredInventory = inventory.filter((item) => {
    const value = search.trim().toLowerCase();

    if (!value) return true;

    return [
      item.csnNumber,
      item.productName,
      item.floorName,
      item.counterName,
    ].some((field) =>
      String(field || "").toLowerCase().includes(value)
    );
  });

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
                placeholder="Search product by CSN or name..."
                getOptionLabel={(product) =>
                  `${product.csnNumber} - ${product.productName}`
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
                placeholder="Search floor..."
                getOptionLabel={(floor) => floor.floorName}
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

          <input
            type="text"
            placeholder="Search product, floor or counter..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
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
                  <th>Available</th>
                  <th>Reserved</th>
                  <th>Low Stock Limit</th>
                  <th>Status</th>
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
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

        )}
      </div>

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
