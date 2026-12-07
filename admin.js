// ---------- Helpers ----------
const $ = s => document.querySelector(s);
const money = n => "₦" + Number(n).toFixed(2);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const load = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const save = (key, value) => localStorage.setItem(key, JSON.stringify(value));
const STATUSES = ["Pending", "Processing", "Delivered", "Cancelled"];
const PAYMENTS = ["Awaiting payment", "Paid"];
const payOf = o => (o.payment === "Paid" ? "Paid" : "Awaiting payment");
const LOW_STOCK = 5;

// Image helpers: use the product's image, or a gray placeholder with its first letter
function imgFor(p) {
  if (p.image) return esc(p.image);
  const letter = encodeURIComponent(((p.name || "?")[0] || "?").toUpperCase());
  return "data:image/svg+xml," +
    "%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E" +
    "%3Crect width='100%25' height='100%25' fill='%23e5e7eb'/%3E" +
    "%3Ctext x='50%25' y='54%25' font-family='sans-serif' font-size='120' fill='%239ca3af' text-anchor='middle' dominant-baseline='middle'%3E" +
    letter + "%3C/text%3E%3C/svg%3E";
}

// Shrink an uploaded photo so it fits in browser storage (max 500px, JPEG)
function resizeImage(file, max = 500) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const defaults = [
  { id: 1, name: "Sneakers",   price: 59.99, category: "Shoes", stock: 20 },
  { id: 2, name: "Backpack",   price: 39.5,  category: "Bags", stock: 20 },
  { id: 3, name: "Headphones", price: 89,    category: "Electronics", stock: 20 },
  { id: 4, name: "Watch",      price: 120,   category: "Accessories", stock: 20 },
  { id: 5, name: "T-Shirt",    price: 19.99, category: "Clothing", stock: 20 },
  { id: 6, name: "Sunglasses", price: 25,    category: "Accessories", stock: 20 },
  { id: 7, name: "Keyboard",   price: 45,    category: "Electronics", stock: 20 },
  { id: 8, name: "Boots",      price: 79,    category: "Shoes", stock: 20 },
];

// State (always re-read from storage so the store and admin stay in sync)
let products = load("products", null);
if (!products) { products = defaults; save("products", products); }
let orders = load("orders", []);

// ---------- Logout ----------
const appEl = $("#app");
$("#logout").onclick = () => { sessionStorage.removeItem("adminAuth"); location.href = "login.html"; };

// ---------- Tabs ----------
$("#tabs").addEventListener("click", e => {
  const view = e.target.dataset.view;
  if (!view) return;
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b === e.target));
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== "view-" + view);
});

// ---------- Rendering ----------
function renderAll() {
  products = load("products", []);
  orders = load("orders", []);
  renderDashboard(); renderProducts(); renderOrders();
}

function ordersTable(list, withActions) {
  if (!list.length) return `<tr><td class="empty">No orders yet.</td></tr>`;
  return `<tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr>` +
    list.map(o => `<tr>
      <td>${esc(o.id)}</td>
      <td>${new Date(o.date).toLocaleDateString()}</td>
      <td>${o.customer ? `${esc(o.customer.name)}<br><small class="muted">${esc(o.customer.phone)}</small>` : `<span class="muted">Guest</span>`}</td>
      <td>${o.items.map(i => `${i.qty}× ${esc(i.name)}`).join(", ")}</td>
      <td>${money(o.total)}</td>
      <td>${withActions
        ? `<select data-pay="${esc(o.id)}">${PAYMENTS.map(p => `<option ${p === payOf(o) ? "selected" : ""}>${p}</option>`).join("")}</select>`
        : `<span class="pill ${payOf(o) === "Paid" ? "pay-paid" : "pay-wait"}">${payOf(o)}</span>`}</td>
      <td>${withActions
        ? `<select data-order="${esc(o.id)}">${STATUSES.map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select>`
        : `<span class="pill ${o.status}">${o.status}</span>`}</td>
    </tr>`).join("");
}

function renderDashboard() {
  const active = orders.filter(o => o.status !== "Cancelled");
  const revenue = active.filter(o => payOf(o) === "Paid").reduce((s, o) => s + o.total, 0);
  const waiting = active.filter(o => payOf(o) !== "Paid").length;
  const low = products.filter(p => p.stock <= LOW_STOCK).length;
  $("#stats").innerHTML = `
    <div class="stat"><span>Products</span><b>${products.length}</b></div>
    <div class="stat"><span>Orders</span><b>${orders.length}</b></div>
    <div class="stat"><span>Revenue (paid)</span><b>${money(revenue)}</b></div>
    <div class="stat ${waiting ? "warn" : ""}"><span>Awaiting payment</span><b>${waiting}</b></div>
    <div class="stat ${low ? "warn" : ""}"><span>Low or out of stock</span><b>${low}</b></div>`;
  $("#recentTable").innerHTML = ordersTable([...orders].reverse().slice(0, 5), false);
}

function renderProducts() {
  const q = $("#productSearch").value.trim().toLowerCase();
  const list = products.filter(p => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q));
  $("#productTable").innerHTML = list.length
    ? `<tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th></th></tr>` +
      list.map(p => `<tr>
        <td><img class="thumb" src="${imgFor(p)}" alt="">${esc(p.name)}</td>
        <td>${esc(p.category)}</td>
        <td>${money(p.price)}</td>
        <td class="${p.stock <= LOW_STOCK ? "low" : ""}">${p.stock}${p.stock === 0 ? " (out)" : ""}</td>
        <td class="actions">
          <button class="btn btn-ghost btn-sm" data-edit="${p.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-del="${p.id}">Delete</button>
        </td></tr>`).join("")
    : `<tr><td class="empty">No products found.</td></tr>`;
  $("#cats").innerHTML = [...new Set(products.map(p => p.category))].map(c => `<option value="${esc(c)}">`).join("");
}

function renderOrders() {
  const f = $("#statusFilter").value;
  const list = [...orders].reverse().filter(o => f === "All" || (f === "Unpaid" ? payOf(o) !== "Paid" && o.status !== "Cancelled" : o.status === f));
  $("#orderTable").innerHTML = ordersTable(list, true);
}

// ---------- Product CRUD ----------
const dialog = $("#productDialog");
const fields = { id: $("#pId"), name: $("#pName"), price: $("#pPrice"), stock: $("#pStock"), category: $("#pCategory") };
let currentImage = "";   // the image for the product being edited (URL, path or data URL)
function showPreview() {
  $("#imgPreview").src = imgFor({ name: fields.name.value || "?", image: currentImage });
}

function openDialog(p) {
  $("#dialogTitle").textContent = p ? "Edit product" : "Add product";
  fields.id.value = p ? p.id : "";
  fields.name.value = p ? p.name : "";
  fields.price.value = p ? p.price : "";
  fields.stock.value = p ? p.stock : "";
  fields.category.value = p ? p.category : "";
  currentImage = p && p.image ? p.image : "";
  $("#pUrl").value = currentImage.startsWith("data:") ? "" : currentImage;
  $("#pFile").value = "";
  showPreview();
  $("#formErr").textContent = "";
  Object.values(fields).forEach(f => f.classList.remove("invalid"));
  dialog.showModal();
}
$("#addProduct").onclick = () => openDialog(null);
$("#cancelDialog").onclick = () => dialog.close();

$("#productForm").addEventListener("submit", e => {
  e.preventDefault();
  const data = {
    name: fields.name.value.trim(),
    price: parseFloat(fields.price.value),
    stock: parseInt(fields.stock.value, 10),
    category: fields.category.value.trim(),
    image: currentImage,
  };
  const bad = [];
  if (!data.name) bad.push("name");
  if (!(data.price > 0)) bad.push("price");
  if (!Number.isInteger(data.stock) || data.stock < 0) bad.push("stock");
  if (!data.category) bad.push("category");
  Object.entries(fields).forEach(([k, el]) => el.classList.toggle("invalid", bad.includes(k)));
  if (bad.length) { $("#formErr").textContent = "Check the highlighted fields."; return; }

  products = load("products", []);
  const id = Number(fields.id.value);
  if (id) products = products.map(p => p.id === id ? { ...p, ...data } : p);
  else products.push({ id: Date.now(), ...data });
  try { save("products", products); }
  catch { return $("#formErr").textContent = "Storage is full. Use a smaller image or an image URL."; }
  dialog.close();
  renderAll();
});

$("#productTable").addEventListener("click", e => {
  const edit = e.target.dataset.edit, del = e.target.dataset.del;
  if (edit) openDialog(products.find(p => p.id === Number(edit)));
  if (del) {
    const p = products.find(p => p.id === Number(del));
    if (confirm(`Delete "${p.name}"? This can't be undone.`)) {
      save("products", products.filter(x => x.id !== p.id));
      renderAll();
    }
  }
});
$("#productSearch").addEventListener("input", renderProducts);

// Image inputs in the product form
$("#pFile").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) { $("#formErr").textContent = "Please choose an image file."; return; }
  try {
    currentImage = await resizeImage(file);
    $("#pUrl").value = "";
    $("#formErr").textContent = "";
    showPreview();
  } catch { $("#formErr").textContent = "Could not read that image."; }
});
$("#pUrl").addEventListener("input", e => { currentImage = e.target.value.trim(); showPreview(); });
$("#removeImg").onclick = () => { currentImage = ""; $("#pUrl").value = ""; $("#pFile").value = ""; showPreview(); };
fields.name.addEventListener("input", () => { if (!currentImage) showPreview(); });

// ---------- Orders ----------
$("#orderTable").addEventListener("change", e => {
  const statusId = e.target.dataset.order, payId = e.target.dataset.pay;
  if (!statusId && !payId) return;
  orders = load("orders", []);
  products = load("products", []);
  orders = orders.map(o => {
    if (payId && o.id === payId) return { ...o, payment: e.target.value };
    if (!statusId || o.id !== statusId) return o;
    const now = e.target.value;
    // Cancelling an order gives its stock back; un-cancelling takes it again
    if ((o.status === "Cancelled") !== (now === "Cancelled")) {
      const sign = now === "Cancelled" ? 1 : -1;
      o.items.forEach(i => {
        const p = products.find(p => p.id === i.id);
        if (p) p.stock = Math.max(0, p.stock + sign * i.qty);
      });
      save("products", products);
    }
    return { ...o, status: now };
  });
  save("orders", orders);
  renderAll();
});
$("#statusFilter").addEventListener("change", renderOrders);

$("#sampleOrders").onclick = () => {
  orders = load("orders", []);
  products = load("products", []);
  if (!products.length) return alert("Add a product first.");
  for (let i = 0; i < 4; i++) {
    const items = [...products].sort(() => Math.random() - .5).slice(0, 1 + Math.floor(Math.random() * 2))
      .map(p => ({ id: p.id, name: p.name, price: p.price, qty: 1 + Math.floor(Math.random() * 2) }));
    orders.push({
      id: "ORD-" + String(orders.length + 1).padStart(4, "0"),
      date: new Date(Date.now() - Math.random() * 6 * 864e5).toISOString(),
      items,
      total: items.reduce((s, x) => s + x.price * x.qty, 0),
      customer: { name: ["Ada Obi", "Tunde K.", "Mary J.", "Sam T."][i], phone: "080" + Math.floor(10000000 + Math.random() * 89999999) },
      payment: Math.random() > 0.5 ? "Paid" : "Awaiting payment",
      status: STATUSES[Math.floor(Math.random() * STATUSES.length)],
    });
  }
  save("orders", orders);
  renderAll();
};

// ---------- Payment settings ----------
const settingsMsg = $("#settingsMsg");
(function fillSettings() {
  const s = load("paymentSettings", {});
  $("#sBank").value = s.bankName || "";
  $("#sName").value = s.accountName || "";
  $("#sNumber").value = s.accountNumber || "";
  $("#sNote").value = s.note || "";
  $("#sWhatsapp").value = s.whatsapp || "";
})();
$("#settingsForm").addEventListener("submit", e => {
  e.preventDefault();
  const s = {
    bankName: $("#sBank").value.trim(),
    accountName: $("#sName").value.trim(),
    accountNumber: $("#sNumber").value.trim(),
    note: $("#sNote").value.trim(),
  };
  const wa = $("#sWhatsapp").value.replace(/[\s+\-()]/g, "");
  if (wa && (!/^\d{8,15}$/.test(wa) || wa.startsWith("0"))) {
    settingsMsg.textContent = "Enter your WhatsApp number with the country code and no leading 0, for example 2348012345678.";
    settingsMsg.className = "error";
    return;
  }
  s.whatsapp = wa;
  if (!s.bankName || !s.accountName) {
    settingsMsg.textContent = "Please enter the bank name and account name.";
    settingsMsg.className = "error";
    return;
  }
  if (!/^[A-Za-z0-9 \-]{6,34}$/.test(s.accountNumber)) {
    settingsMsg.textContent = "Enter a valid account number (letters, numbers, spaces or hyphens, 6 to 34 characters).";
    settingsMsg.className = "error";
    return;
  }
  save("paymentSettings", s);
  settingsMsg.textContent = "Saved. Customers will now see these details at checkout.";
  settingsMsg.className = "ok";
});

$("#clearOrders").onclick = () => {
  const count = load("orders", []).length;
  if (!count) return alert("There are no orders to delete.");
  if (!confirm(`Delete all ${count} orders? This can't be undone.`)) return;
  save("orders", []);
  renderAll();
};

// Keep admin in sync when the store tab changes data
window.addEventListener("storage", () => { if (!appEl.hidden) renderAll(); });

// Draw everything once the page loads
renderAll();
