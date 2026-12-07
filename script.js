// 1. Product data (later you can load this from a JSON file or an API)
const defaultProducts = [
  { id: 1, name: "Sneakers",   price: 59.99, category: "Shoes" },
  { id: 2, name: "Backpack",   price: 39.5,  category: "Bags" },
  { id: 3, name: "Headphones", price: 89,    category: "Electronics" },
  { id: 4, name: "Watch",      price: 120,   category: "Accessories" },
  { id: 5, name: "T-Shirt",    price: 19.99, category: "Clothing" },
  { id: 6, name: "Sunglasses", price: 25,    category: "Accessories" },
  { id: 7, name: "Keyboard",   price: 45,    category: "Electronics" },
  { id: 8, name: "Boots",      price: 79,    category: "Shoes" },
];

// Products are shared with the admin page through localStorage
function loadProducts() {
  try {
    const saved = JSON.parse(localStorage.getItem("products"));
    if (Array.isArray(saved)) return saved;
  } catch {}
  return defaultProducts.map(p => ({ ...p, stock: 20 }));
}
let products = loadProducts();

// 2. State
let cart = JSON.parse(localStorage.getItem("cart") || "[]"); // [{id, qty}]
cart = cart.filter(i => products.some(p => p.id === i.id));
let activeCategory = "All";
let searchText = "";

// 3. Elements
const productsEl = document.getElementById("products");
const filtersEl = document.getElementById("filters");
const cartEl = document.getElementById("cart");
const cartItemsEl = document.getElementById("cartItems");
const cartCountEl = document.getElementById("cartCount");
const cartTotalEl = document.getElementById("cartTotal");

const money = n => "₦" + n.toFixed(2);

// Image helpers: use the product's image, or a gray placeholder with its first letter
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
function imgFor(p) {
  if (p.image) return esc(p.image);
  const letter = encodeURIComponent(((p.name || "?")[0] || "?").toUpperCase());
  return "data:image/svg+xml," +
    "%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E" +
    "%3Crect width='100%25' height='100%25' fill='%23e5e7eb'/%3E" +
    "%3Ctext x='50%25' y='54%25' font-family='sans-serif' font-size='120' fill='%239ca3af' text-anchor='middle' dominant-baseline='middle'%3E" +
    letter + "%3C/text%3E%3C/svg%3E";
}

// 4. Render products
function renderProducts() {
  const list = products.filter(p =>
    (activeCategory === "All" || p.category === activeCategory) &&
    p.name.toLowerCase().includes(searchText)
  );
  productsEl.innerHTML = list.length ? list.map(p => `
    <article class="product">
      <img src="${imgFor(p)}" alt="${esc(p.name)}" loading="lazy">
      <span class="category">${p.category}</span>
      <h3>${p.name}</h3>
      <span class="price">${money(p.price)}</span>
      ${p.stock > 0 ? `<button data-add="${p.id}">Add to cart</button>` : `<button disabled>Out of stock</button>`}
    </article>`).join("") : "<p class='empty'>No products found.</p>";
}

function renderFilters() {
  const cats = ["All", ...new Set(products.map(p => p.category))];
  filtersEl.innerHTML = cats.map(c =>
    `<button class="${c === activeCategory ? "active" : ""}" data-cat="${c}">${c}</button>`).join("");
}

// 5. Cart logic
function saveCart() { localStorage.setItem("cart", JSON.stringify(cart)); }

function addToCart(id) {
  const product = products.find(p => p.id === id);
  const item = cart.find(i => i.id === id);
  if (item && item.qty >= product.stock) return alert("No more stock available.");
  item ? item.qty++ : cart.push({ id, qty: 1 });
  renderCart();
}

function changeQty(id, delta) {
  const item = cart.find(i => i.id === id);
  item.qty += delta;
  if (item.qty <= 0) cart = cart.filter(i => i.id !== id);
  renderCart();
}

function renderCart() {
  saveCart();
  let total = 0, count = 0;
  cartItemsEl.innerHTML = cart.length ? cart.map(i => {
    const p = products.find(p => p.id === i.id);
    total += p.price * i.qty; count += i.qty;
    return `<li>
      <span class="item"><img class="thumb" src="${imgFor(p)}" alt=""><span>${p.name}<br><small>${money(p.price)}</small></span></span>
      <span class="qty">
        <button data-dec="${p.id}">−</button> ${i.qty} <button data-inc="${p.id}">+</button>
      </span></li>`;
  }).join("") : "<li class='empty'>Your cart is empty.</li>";
  cartCountEl.textContent = count;
  cartTotalEl.textContent = money(total);
}

// 6. Events (event delegation: one listener handles many buttons)
productsEl.addEventListener("click", e => {
  const id = e.target.dataset.add;
  if (id) addToCart(Number(id));
});
filtersEl.addEventListener("click", e => {
  if (e.target.dataset.cat) {
    activeCategory = e.target.dataset.cat;
    renderFilters(); renderProducts();
  }
});
cartItemsEl.addEventListener("click", e => {
  if (e.target.dataset.inc) changeQty(Number(e.target.dataset.inc), 1);
  if (e.target.dataset.dec) changeQty(Number(e.target.dataset.dec), -1);
});
document.getElementById("search").addEventListener("input", e => {
  searchText = e.target.value.toLowerCase();
  renderProducts();
});
document.getElementById("cartBtn").onclick = () => cartEl.classList.add("open");
document.getElementById("closeCart").onclick = () => cartEl.classList.remove("open");
// ---------- Checkout with bank transfer ----------
const payDialog = document.getElementById("payDialog");
const payForm = document.getElementById("payForm");
const paySuccess = document.getElementById("paySuccess");
const payBox = document.getElementById("payBox");
const payError = document.getElementById("payError");
let pendingOrderId = "";

const getSettings = () => { try { return JSON.parse(localStorage.getItem("paymentSettings")) || null; } catch { return null; } };
const getOrders = () => { try { return JSON.parse(localStorage.getItem("orders")) || []; } catch { return []; } };
const nextOrderId = list => "ORD-" + String(list.length + 1).padStart(4, "0");

document.getElementById("checkout").onclick = () => {
  if (!cart.length) return alert("Your cart is empty.");
  const settings = getSettings();
  const total = cart.reduce((sum, i) => sum + products.find(p => p.id === i.id).price * i.qty, 0);
  pendingOrderId = nextOrderId(getOrders());

  payBox.innerHTML = settings ? `
    <p>Transfer exactly <strong>${money(total)}</strong> to this account:</p>
    <dl>
      <dt>Bank</dt><dd>${esc(settings.bankName)}</dd>
      <dt>Account name</dt><dd>${esc(settings.accountName)}</dd>
      <dt>Account number</dt><dd>${esc(settings.accountNumber)} <button type="button" class="copy" data-copy="${esc(settings.accountNumber)}">Copy</button></dd>
      <dt>Reference</dt><dd>${pendingOrderId} <button type="button" class="copy" data-copy="${pendingOrderId}">Copy</button></dd>
    </dl>
    <p class="pay-note">Put the reference in the payment description so we can match your payment.${settings.note ? " " + esc(settings.note) : ""}</p>`
    : `<p class="pay-warning">Payment details have not been set up yet. Please contact the store.</p>`;

  document.getElementById("payConfirm").disabled = !settings;
  payForm.reset();
  payError.textContent = "";
  payForm.hidden = false;
  paySuccess.hidden = true;
  payDialog.showModal();
};

// Copy buttons (event delegation)
payBox.addEventListener("click", async e => {
  const text = e.target.dataset.copy;
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    e.target.textContent = "Copied";
  } catch {
    e.target.textContent = "Select and copy";
  }
  setTimeout(() => (e.target.textContent = "Copy"), 1500);
});

payForm.addEventListener("submit", e => {
  e.preventDefault();
  const name = document.getElementById("custName").value.trim();
  const phone = document.getElementById("custPhone").value.trim();
  if (name.length < 2) return (payError.textContent = "Please enter your full name.");
  if (!/^[0-9+()\-\s]{7,20}$/.test(phone)) return (payError.textContent = "Please enter a valid phone number.");

  const orders = getOrders();
  const items = cart.map(i => {
    const p = products.find(p => p.id === i.id);
    p.stock -= i.qty;   // reserve the stock for this order
    return { id: p.id, name: p.name, price: p.price, qty: i.qty };
  });
  const total = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const id = orders.some(o => o.id === pendingOrderId) ? nextOrderId(orders) : pendingOrderId;
  orders.push({
    id,
    date: new Date().toISOString(),
    customer: { name, phone },
    items,
    total,
    payment: "Awaiting payment",
    status: "Pending",
  });
  localStorage.setItem("orders", JSON.stringify(orders));
  localStorage.setItem("products", JSON.stringify(products));

  // WhatsApp: a ready-made message with the order details
  const wa = (getSettings() || {}).whatsapp;
  const waLink = wa
    ? "https://wa.me/" + wa + "?text=" + encodeURIComponent(
        `Hello, I have made payment for order ${id}.\nName: ${name}\nAmount: ${money(total)}\nPlease confirm.`)
    : "";
  const waBtn = document.getElementById("waBtn");
  waBtn.hidden = !waLink;
  if (waLink) waBtn.href = waLink;

  document.getElementById("successMsg").textContent =
    `Thank you, ${name}! Your order ${id} is saved.` +
    (waLink ? " Please send your payment receipt on WhatsApp so we can confirm it."
            : " We will confirm it as soon as we see your payment.");
  payForm.hidden = true;
  paySuccess.hidden = false;
  cart = [];
  renderCart();
  renderProducts();
  cartEl.classList.remove("open");
  if (waLink) window.open(waLink, "_blank", "noopener");
});
document.getElementById("payCancel").onclick = () => payDialog.close();
document.getElementById("payClose").onclick = () => payDialog.close();

// 7. Start
renderFilters(); renderProducts(); renderCart();
