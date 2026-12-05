import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

const getDate = (value) => {
  if (!value) return null;

  const date = typeof value.toDate === "function"
    ? value.toDate()
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
};

const getDateKey = (value) => {
  const date = getDate(value);
  if (!date) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
};

const formatDate = (value) => {
  const date = getDate(value);
  return date
    ? date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "Not available";
};

const formatQuantity = (value) =>
  Number(value || 0).toLocaleString("en-IN");

const formatPeriod = (fromDate, toDate) =>
  `${fromDate} to ${toDate}`;

const applyTableStyles = {
  theme: "grid",
  styles: {
    fontSize: 8,
    cellPadding: 2,
    overflow: "linebreak",
  },
  headStyles: {
    fillColor: [23, 37, 84],
    textColor: 255,
  },
  margin: { left: 10, right: 10 },
};

const addPageNumbers = (document) => {
  const pageCount = document.getNumberOfPages();

  for (let page = 1; page <= pageCount; page += 1) {
    document.setPage(page);
    document.setFontSize(8);
    document.text(
      `Page ${page} of ${pageCount}`,
      document.internal.pageSize.getWidth() - 10,
      document.internal.pageSize.getHeight() - 6,
      { align: "right" },
    );
  }
};

const safeFilename = (value) =>
  value.replace(/[^a-z0-9_-]+/gi, "_");

const addReportHeading = (document, title, subtitle) => {
  document.setFontSize(18);
  document.setTextColor(23, 37, 84);
  document.text(title, 10, 14);
  document.setFontSize(9);
  document.setTextColor(80, 80, 80);
  document.text(subtitle, 10, 21);
};

export const downloadWarehouseInventoryPdf = ({
  inventory,
  movements,
  fromDate,
  toDate,
}) => {
  const document = new jsPDF({ orientation: "landscape" });
  const period = formatPeriod(fromDate, toDate);

  addReportHeading(
    document,
    "Warehouse Inventory Report",
    `Current stock snapshot and stock movements from ${period}`,
  );
  document.setFontSize(8);
  document.text(
    `Current stock as of ${new Date().toLocaleString("en-IN")}`,
    10,
    27,
  );

  const currentStock = [...inventory].sort((a, b) =>
    String(a.productName || "").localeCompare(String(b.productName || "")),
  );

  autoTable(document, {
    ...applyTableStyles,
    startY: 32,
    head: [[
      "HSN / CSN",
      "Product",
      "Price",
      "Available",
      "Reserved",
      "Low Stock Limit",
      "Unit",
    ]],
    body: currentStock.length
      ? currentStock.map((item) => [
          item.csnNumber || "",
          item.productName || "",
          Number(item.price || 0).toFixed(2),
          formatQuantity(item.availableQuantity),
          formatQuantity(item.reservedQuantity),
          formatQuantity(item.lowStockLimit),
          item.unit || "",
        ])
      : [["No warehouse stock records", "", "", "", "", "", ""]],
  });

  document.addPage();
  addReportHeading(
    document,
    "Warehouse Stock Movements",
    `Movement date range: ${period}`,
  );

  const rangedMovements = movements
    .filter((movement) => {
      const movementDate = getDateKey(
        movement.transferDate || movement.createdAt,
      );
      return movementDate >= fromDate && movementDate <= toDate;
    })
    .sort((a, b) => {
      const dateA = getDate(a.transferDate || a.createdAt)?.getTime() || 0;
      const dateB = getDate(b.transferDate || b.createdAt)?.getTime() || 0;
      return dateA - dateB;
    });

  autoTable(document, {
    ...applyTableStyles,
    startY: 28,
    head: [[
      "Date",
      "Movement",
      "HSN / CSN",
      "Product",
      "Quantity",
      "Previous Stock",
      "New Stock",
      "Reason",
    ]],
    body: rangedMovements.length
      ? rangedMovements.map((movement) => [
          formatDate(movement.transferDate || movement.createdAt),
          movement.movementType || "",
          movement.csnNumber || "",
          movement.productName || "",
          formatQuantity(movement.quantity),
          formatQuantity(movement.previousQuantity),
          formatQuantity(movement.newQuantity),
          movement.reason || "",
        ])
      : [["No stock movements in this date range", "", "", "", "", "", "", ""]],
  });

  addPageNumbers(document);
  document.save(
    `Warehouse_Inventory_${safeFilename(fromDate)}_to_${safeFilename(toDate)}.pdf`,
  );
};

const getSessionAddOns = (session, movements) => {
  const startedDate = getDateKey(session.startedAt);
  const closedDate = getDateKey(session.closedAt) || startedDate;

  const matchingMovements = movements.filter((movement) => {
    const sameCounter = session.counterId
      ? movement.counterId === session.counterId
      : movement.counterName === session.counterName;
    const movementDate = getDateKey(
      movement.transferDate || movement.createdAt,
    );

    return (
      sameCounter &&
      movementDate >= startedDate &&
      movementDate <= closedDate
    );
  });

  const addOnsById = new Map();

  matchingMovements.forEach((movement) => {
    const id = movement.transferId || movement.id;
    let addOn = addOnsById.get(id);

    if (!addOn) {
      addOn = {
        date: movement.transferDate || movement.createdAt,
        recordedAt: movement.createdAt,
        quantities: new Map(),
      };
      addOnsById.set(id, addOn);
    }

    const productId = String(
      movement.productId || `${movement.csnNumber || ""}_${movement.productName || ""}`,
    );
    const quantity = Number(movement.quantity || 0);
    addOn.quantities.set(
      productId,
      (addOn.quantities.get(productId) || 0) + quantity,
    );
  });

  return [...addOnsById.entries()]
    .map(([id, addOn]) => ({ id, ...addOn }))
    .sort((a, b) => {
      const dateA = getDate(a.date)?.getTime() || 0;
      const dateB = getDate(b.date)?.getTime() || 0;
      const recordedA = getDate(a.recordedAt)?.getTime() || 0;
      const recordedB = getDate(b.recordedAt)?.getTime() || 0;
      return dateA - dateB || recordedA - recordedB;
    });
};

const getSessionStockRows = (session, addOns, movements) => {
  const rowsByAlias = new Map();
  const rows = new Set();

  const getProductAliases = (item) => {
    const aliases = [];

    if (item.productId) aliases.push(`product:${item.productId}`);
    if (item.inventoryId) aliases.push(`inventory:${item.inventoryId}`);

    const price =
      item.price === undefined || item.price === null || item.price === ""
        ? ""
        : Number(item.price).toFixed(2);
    const details = [
      String(item.csnNumber || "").trim().toLowerCase(),
      String(item.productName || "").trim().toLowerCase(),
      price,
    ].join("|");

    if (details !== "||") aliases.push(`details:${details}`);

    return aliases;
  };

  const ensureRow = (item) => {
    const aliases = getProductAliases(item);
    let row = aliases
      .map((alias) => rowsByAlias.get(alias))
      .find(Boolean);

    if (!row) {
      row = {
        productName: item.productName || "Unnamed product",
        csnNumber: item.csnNumber || "",
        unit: item.unit || "Piece",
        opening: null,
        systemClosing: null,
        physicalClosing: null,
        difference: null,
        addOns: new Map(),
      };
      rows.add(row);
    }

    aliases.forEach((alias) => rowsByAlias.set(alias, row));
    return row;
  };

  (Array.isArray(session.openingStock) ? session.openingStock : [])
    .forEach((item) => {
      const row = ensureRow(item);
      row.productName = item.productName || row.productName;
      row.csnNumber = item.csnNumber || row.csnNumber;
      row.unit = item.unit || row.unit;
      row.opening = Number(item.quantity ?? item.availableQuantity ?? 0);
    });

  (Array.isArray(session.closingStock) ? session.closingStock : [])
    .forEach((item) => {
      const row = ensureRow(item);
      row.productName = item.productName || row.productName;
      row.csnNumber = item.csnNumber || row.csnNumber;
      row.unit = item.unit || row.unit;
      row.systemClosing = Number(item.systemQuantity ?? item.quantity ?? 0);
      row.physicalClosing =
        item.physicalQuantity === undefined
          ? null
          : Number(item.physicalQuantity);
      row.difference =
        item.difference === undefined ? null : Number(item.difference);
    });

  addOns.forEach((addOn, addOnIndex) => {
    addOn.quantities.forEach((quantity, productId) => {
      const movement = movements.find(
        (item) => String(item.productId) === productId,
      );
      const row = ensureRow(movement || {
        productId,
        productName: "Unnamed product",
      });
      row.addOns.set(addOnIndex, quantity);
    });
  });

  return [...rows].sort((a, b) =>
    a.productName.localeCompare(b.productName),
  );
};

export const downloadCounterSessionPdf = ({
  sessions,
  movements,
  fromDate,
  toDate,
  floorName,
  counterName,
}) => {
  const document = new jsPDF({ orientation: "landscape" });
  const period = formatPeriod(fromDate, toDate);

  sessions.forEach((session, sessionIndex) => {
    if (sessionIndex > 0) {
      document.addPage();
    }

    const addOns = getSessionAddOns(session, movements);
    const stockRows = getSessionStockRows(session, addOns, movements);
    const sessionId = session.sessionId || session.id;

    addReportHeading(
      document,
      "Counter Session Stock Report",
      `Sessions started ${period} | Floor: ${floorName} | Counter: ${counterName}`,
    );

    document.setFontSize(9);
    document.setTextColor(30, 30, 30);
    document.text(
      `Session: ${sessionId}   Floor: ${session.floorName || "-"}   Counter: ${session.counterName || "-"}   Staff: ${session.activeUserName || "Unknown"}`,
      10,
      29,
    );
    document.text(
      `Started: ${formatDate(session.startedAt)}   Closed: ${formatDate(session.closedAt)}`,
      10,
      35,
    );

    const columns = [
      { header: "Product", dataKey: "productName" },
      { header: "HSN / CSN", dataKey: "csnNumber" },
      { header: "Opening Stock", dataKey: "opening" },
      ...addOns.map((addOn, index) => ({
        header: `Add-on ${index + 1}\n${getDateKey(addOn.date)}`,
        dataKey: `addOn${index}`,
      })),
      { header: "System Closing", dataKey: "systemClosing" },
      { header: "Physical Closing", dataKey: "physicalClosing" },
      { header: "Difference", dataKey: "difference" },
      { header: "Unit", dataKey: "unit" },
    ];

    const body = stockRows.map((row) => {
      const tableRow = {
        productName: row.productName,
        csnNumber: row.csnNumber,
        opening: row.opening === null ? "-" : formatQuantity(row.opening),
        systemClosing:
          row.systemClosing === null
            ? "-"
            : formatQuantity(row.systemClosing),
        physicalClosing:
          row.physicalClosing === null
            ? "-"
            : formatQuantity(row.physicalClosing),
        difference:
          row.difference === null ? "-" : formatQuantity(row.difference),
        unit: row.unit,
      };

      addOns.forEach((_, index) => {
        const quantity = row.addOns.get(index);
        tableRow[`addOn${index}`] =
          quantity === undefined ? "-" : formatQuantity(quantity);
      });

      return tableRow;
    });

    autoTable(document, {
      ...applyTableStyles,
      startY: 41,
      columns,
      body: body.length
        ? body
        : [{ productName: "No stock records available" }],
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: ["productName", "csnNumber"],
      styles: {
        ...applyTableStyles.styles,
        fontSize: 7,
      },
    });

    if (addOns.length > 0) {
      const detailsY = document.lastAutoTable.finalY + 8;
      if (detailsY < document.internal.pageSize.getHeight() - 25) {
        document.setFontSize(8);
        document.text(
          `Add-on transfers during this session: ${addOns.length}`,
          10,
          detailsY,
        );
      }
    }
  });

  addPageNumbers(document);
  document.save(
    `Counter_Stock_${safeFilename(fromDate)}_to_${safeFilename(toDate)}.pdf`,
  );
};
