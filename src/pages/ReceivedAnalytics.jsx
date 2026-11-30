
import React, { useEffect, useMemo, useState } from "react";

import {
    FiCalendar,
    FiTrendingDown,
    FiTrendingUp,
    FiPackage,
} from "react-icons/fi";

import { subscribeToReceivedAnalytics } from "../services/receivedAnalyticsService";
import "../styles/ReceivedAnalytics.css";

// ==========================================
// DATE HELPERS
// ==========================================

const pad = (n) => String(n).padStart(2, "0");

const dateInput = (date) =>
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const today = new Date();

const startMonth = new Date(
    today.getFullYear(),
    today.getMonth(),
    1
);

const asDate = (value) => {
    if (!value) return null;

    const date =
        typeof value?.toDate === "function"
            ? value.toDate()
            : new Date(value);

    return Number.isNaN(date.getTime()) ? null : date;
};

// IMPORTANT: Declare movementDate BEFORE aggregate.
const movementDate = (movement) => {
    return asDate(movement.createdAt);
};

const startOf = (value) => {
    if (!value) return null;

    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day, 0, 0, 0, 0);
};

const endOf = (value) => {
    if (!value) return null;

    const [year, month, day] = value.split("-").map(Number);

    return new Date(year, month - 1, day, 23, 59, 59, 999);
};

const fmt = (number) =>
    Number(number || 0).toLocaleString("en-IN");

// ==========================================
// AGGREGATE RECEIVED STOCK MOVEMENTS
// ==========================================

function aggregate(movements, from, to) {
    const totals = new Map();

    movements.forEach((movement) => {
        const quantity = Number(movement.quantity || 0);
        const receivedOn = movementDate(movement);

        // Only count actual counter receipt movements.
        if (
            movement.movementType !== "RECEIVE_IN" ||
            movement.locationType !== "counter" ||
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            !receivedOn ||
            receivedOn < from ||
            receivedOn > to
        ) {
            return;
        }

        const id =
            movement.productId ||
            movement.csnNumber ||
            movement.productName;

        if (!id) return;

        const row = totals.get(id) || {
            productId: id,
            productName: movement.productName || "Unnamed product",
            csnNumber: movement.csnNumber || "N/A",
            quantity: 0,
        };

        row.quantity += quantity;

        totals.set(id, row);
    });

    return [...totals.values()].sort(
        (a, b) => b.quantity - a.quantity
    );
}

// ==========================================
// RECEIVED ANALYTICS COMPONENT
// ==========================================

export default function ReceivedAnalytics() {
    const [movements, setMovements] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [period, setPeriod] = useState("daily");

    const [day, setDay] = useState(dateInput(today));

    const [month, setMonth] = useState(
        `${today.getFullYear()}-${pad(today.getMonth() + 1)}`
    );

    const [fromDate, setFromDate] = useState(
        dateInput(startMonth)
    );

    const [toDate, setToDate] = useState(
        dateInput(today)
    );

    // ==========================================
    // FIRESTORE REALTIME SUBSCRIPTION
    // ==========================================

    useEffect(() => {
        setLoading(true);
        setError("");

        const unsubscribe = subscribeToReceivedAnalytics(
            (data) => {
                console.log("Received analytics movements:", data);

                setMovements(data);
                setLoading(false);
            },
            (err) => {
                console.error("Received analytics error:", err);

                setError(
                    err?.message || "Unable to load received stock analytics."
                );

                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, []);

    // ==========================================
    // DAILY / MONTHLY / CUSTOM DATE RANGE
    // ==========================================

    const range = useMemo(() => {
        if (period === "daily") {
            return [startOf(day), endOf(day)];
        }

        if (period === "monthly") {
            const [year, monthNumber] = month.split("-").map(Number);

            if (!year || !monthNumber) {
                return [null, null];
            }

            return [
                new Date(year, monthNumber - 1, 1, 0, 0, 0, 0),
                new Date(year, monthNumber, 0, 23, 59, 59, 999),
            ];
        }

        return [
            startOf(fromDate),
            endOf(toDate),
        ];
    }, [period, day, month, fromDate, toDate]);

    // ==========================================
    // FILTER AND AGGREGATE PRODUCTS
    // ==========================================

    const rows = useMemo(() => {
        if (
            !range[0] ||
            !range[1] ||
            range[0] > range[1]
        ) {
            return [];
        }

        return aggregate(
            movements,
            range[0],
            range[1]
        );
    }, [movements, range]);

    // ==========================================
    // SUMMARY
    // ==========================================

    const total = rows.reduce(
        (sum, item) => sum + item.quantity,
        0
    );

    // Only one product with the highest received quantity.
    const highest = rows.length > 0 ? [rows[0]] : [];

    // Only one product with the lowest received quantity.
    const lowest =
        rows.length > 0
            ? [[...rows].sort((a, b) => a.quantity - b.quantity)[0]]
            : [];

    // Check if any received movement is missing its timestamp.
    const hasMissingDates = movements.some(
        (movement) =>
            movement.movementType === "RECEIVE_IN" &&
            Number(movement.quantity || 0) > 0 &&
            !movementDate(movement)
    );

    // ==========================================
    // PRODUCT LIST
    // ==========================================

    const list = (items, kind) => {
        if (!items.length) {
            return (
                <div className="ra-empty">
                    No received products found for this period.
                </div>
            );
        }

        return (
            <div>
                {items.map((product, index) => (
                    <div className="ra-row" key={product.productId}>
                        <span className="ra-rank">
                            {index + 1}
                        </span>

                        <div className="ra-product">
                            <strong>{product.productName}</strong>

                            <small>
                                CSN: {product.csnNumber}
                            </small>
                        </div>

                        <strong className={`ra-qty ${kind}`}>
                            {fmt(product.quantity)} units
                        </strong>
                    </div>
                ))}
            </div>
        );
    };

    // ==========================================
    // UI
    // ==========================================

    const invalidRange =
        !range[0] ||
        !range[1] ||
        range[0] > range[1];

    return (
        <section className="ra-section">

            {/* HEADER */}
            <div className="ra-heading">
                <div>
                    <span className="ra-eyebrow">
                        PRODUCT PERFORMANCE
                    </span>

                    <h2>
                        Highest & Lowest Received Products
                    </h2>

                    <p>
                        Based on received stock movement history.
                    </p>
                </div>

                <div className="ra-icon">
                    <FiPackage />
                </div>
            </div>

            {/* DATE FILTERS */}
            <div className="ra-filters">

                <div className="ra-tabs">
                    {[
                        ["daily", "Daily"],
                        ["monthly", "Monthly"],
                        ["custom", "Custom range"],
                    ].map(([value, label]) => (
                        <button
                            type="button"
                            key={value}
                            className={period === value ? "active" : ""}
                            onClick={() => setPeriod(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="ra-dates">

                    {period === "daily" && (
                        <label>
                            <FiCalendar />
                            Date

                            <input
                                type="date"
                                value={day}
                                onChange={(e) => setDay(e.target.value)}
                            />
                        </label>
                    )}

                    {period === "monthly" && (
                        <label>
                            <FiCalendar />
                            Month

                            <input
                                type="month"
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            />
                        </label>
                    )}

                    {period === "custom" && (
                        <>
                            <label>
                                From

                                <input
                                    type="date"
                                    value={fromDate}
                                    max={toDate}
                                    onChange={(e) => setFromDate(e.target.value)}
                                />
                            </label>

                            <label>
                                To

                                <input
                                    type="date"
                                    value={toDate}
                                    min={fromDate}
                                    onChange={(e) => setToDate(e.target.value)}
                                />
                            </label>
                        </>
                    )}

                </div>
            </div>

            {/* ERROR */}
            {error && (
                <div className="ra-error">
                    {error}
                </div>
            )}

            {/* LOADING */}
            {loading ? (
                <div className="ra-empty">
                    Loading received stock analytics...
                </div>
            ) : (
                <>
                    {invalidRange && (
                        <div className="ra-error">
                            Select a valid date range.
                        </div>
                    )}

                    {/* SUMMARY */}
                    <div className="ra-summary">

                        <div>
                            <span>Total received units</span>
                            <strong>{fmt(total)}</strong>
                        </div>

                        <div>
                            <span>Products received</span>
                            <strong>{fmt(rows.length)}</strong>
                        </div>

                    </div>

                    {/* HIGHEST AND LOWEST */}
                    <div className="ra-grid">

                        <div className="ra-card">

                            <div className="ra-card-title highest">
                                <FiTrendingUp />

                                <div>
                                    <h3>Highest received</h3>
                                    <p>Most received units</p>
                                </div>
                            </div>

                            {list(highest, "highest")}

                        </div>

                        <div className="ra-card">

                            <div className="ra-card-title lowest">
                                <FiTrendingDown />

                                <div>
                                    <h3>Lowest received</h3>
                                    <p>Fewest units among products received</p>
                                </div>
                            </div>

                            {list(lowest, "lowest")}

                        </div>

                    </div>
                </>
            )}

            {/* MISSING TIMESTAMP WARNING */}
            {hasMissingDates && (
                <div className="ra-note">
                    Some received stock movements have no createdAt
                    timestamp. They are excluded from date-based reports.
                </div>
            )}

        </section>
    );
}
