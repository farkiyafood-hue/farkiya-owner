import { auth, db } from "/farkiya-food-junction../assets/firebase.js";
import {
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  doc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";
import { initSound, notifyNew } from "./sound.js";

const OWNER_UID = "mah6Z86Va7fVcZXCPD2cZHJpxpf2";

const authCheck = document.getElementById("authCheck");
const loginBox = document.getElementById("loginBox");
const dashboard = document.getElementById("dashboard");
const loginError = document.getElementById("loginError");
const orderList = document.getElementById("orderList");
const message = document.getElementById("message");

let orders = [];
let currentFilter = "All";
let stopOrders = null;
let firstLoad = true;

const norm = s => String(s || "").toLowerCase();
const dayKey = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
let lastDay = dayKey(new Date());

/* Raat 12 baje din badle to dashboard apne aap naye din par aa jaye */
setInterval(() => {
  const k = dayKey(new Date());
  if (k !== lastDay) {
    lastDay = k;
    refreshView();
  }
}, 30000);

/* ---------- Login ---------- */
document.getElementById("loginBtn").addEventListener("click", async () => {
  loginError.textContent = "";
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;

  if (!email || !password) {
    loginError.textContent = "Email और Password भरें।";
    return;
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (error) {
    loginError.textContent = "Login नहीं हुआ। Email और Password जाँचें।";
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  await signOut(auth);
});

/* Firebase jab tak login ki sthiti pakki na kar le, login box nahi dikhega */
onAuthStateChanged(auth, (user) => {
  clearTimeout(window.__authTimer);
  authCheck.classList.add("hidden");

  if (stopOrders) {
    stopOrders();
    stopOrders = null;
  }

  if (!user) {
    loginBox.classList.remove("hidden");
    dashboard.classList.add("hidden");
    return;
  }

  if (user.uid !== OWNER_UID) {
    loginBox.classList.remove("hidden");
    dashboard.classList.add("hidden");
    loginError.textContent = "यह अकाउंट Owner अकाउंट नहीं है।";
    signOut(auth);
    return;
  }

  loginBox.classList.add("hidden");
  dashboard.classList.remove("hidden");
  initSound();
  listenForOrders();
});

/* ---------- Live orders ---------- */
function listenForOrders() {
  message.textContent = "ऑर्डर लोड हो रहे हैं...";
  firstLoad = true;

  const q = query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(200));

  stopOrders = onSnapshot(q, (snapshot) => {
    let fresh = 0;
    if (!firstLoad) {
      snapshot.docChanges().forEach(c => {
        if (c.type === "added" && !c.doc.metadata.hasPendingWrites) fresh++;
      });
    }
    firstLoad = false;

    orders = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    message.textContent = "";
    refreshView();
    if (fresh) notifyNew(fresh);
  }, (error) => {
    message.textContent = "ऑर्डर लोड नहीं हुए। Firebase Rules जाँचें।";
  });
}

/* Aaj ke orders + purane wo orders jo abhi pending/accepted hain */
function split() {
  const today = dayKey(new Date());
  const todays = [], old = [];
  orders.forEach(o => {
    const d = o.createdAt?.toDate?.();
    if (!d || dayKey(d) === today) todays.push(o);
    else if (["pending", "accepted"].includes(norm(o.status))) old.push(o);
  });
  return { todays, old, today };
}

function refreshView() {
  document.getElementById("todayLabel").textContent =
    "· " + new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", weekday: "short" });
  updateStats();
  renderOrders();
}

function updateStats() {
  const { todays } = split();
  const count = s => todays.filter(o => norm(o.status) === s).length;
  const sales = todays
    .filter(o => norm(o.status) === "completed")
    .reduce((n, o) => n + (Number(o.total) || 0), 0);
  document.getElementById("totalOrders").textContent = todays.length;
  document.getElementById("pendingCount").textContent = count("pending");
  document.getElementById("acceptedCount").textContent = count("accepted");
  document.getElementById("completedCount").textContent = count("completed");
  document.getElementById("salesToday").textContent = "₹" + sales.toLocaleString("en-IN");
}

function line(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d;
}

function renderOrders() {
  const { todays, old, today } = split();
  const filtered = [...old, ...todays].filter(o =>
    currentFilter === "All" || norm(o.status) === norm(currentFilter)
  );

  orderList.replaceChildren();

  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = currentFilter === "All"
      ? "आज अभी कोई ऑर्डर नहीं आया है।"
      : "इस कैटेगरी में अभी कोई ऑर्डर नहीं है।";
    orderList.appendChild(empty);
    return;
  }

  filtered.forEach(o => {
    const status = norm(o.status);
    const isDelivery = o.type === "delivery";
    const d = o.createdAt?.toDate?.();
    const isOld = !!d && dayKey(d) !== today;

    const card = document.createElement("div");
    card.className = "order " + status;

    const top = document.createElement("div");
    top.className = "order-top";

    const heading = document.createElement("div");
    const title = document.createElement("h3");
    title.textContent = "Order #" + o.id.slice(0, 5).toUpperCase();
    const when = document.createElement("small");
    when.textContent = d
      ? d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
      : "";
    const badge = document.createElement("div");
    badge.className = "badge" + (isDelivery ? " del" : "");
    if (isDelivery) {
      badge.textContent = "🛵 Delivery";
    } else {
      const tb = o.table ?? o.tableNumber ?? "—";
      badge.textContent = "🍽️ Table " + tb + (o.chair ? " · Chair " + o.chair : "");
    }
    heading.append(title, when, badge);

    if (isOld) {
      const tag = document.createElement("span");
      tag.className = "old";
      tag.textContent = "⚠️ Purana order — abhi tak pura nahi hua";
      heading.appendChild(tag);
    }

    const pill = document.createElement("span");
    pill.className = "pill " + status;
    pill.textContent = status ? status.charAt(0).toUpperCase() + status.slice(1) : "Unknown";
    top.append(heading, pill);
    card.appendChild(top);

    if (isDelivery) {
      const cust = document.createElement("div");
      cust.className = "cust";
      cust.appendChild(line("👤 " + (o.name || "")));
      const ph = document.createElement("div");
      ph.append("📞 ");
      const a = document.createElement("a");
      const digits = String(o.phone || "").replace(/\D/g, "");
      a.href = "tel:" + digits;
      a.textContent = digits || "—";
      ph.appendChild(a);
      cust.appendChild(ph);
      cust.appendChild(line("📍 " + (o.address || "")));
      card.appendChild(cust);
    }

    const items = document.createElement("div");
    items.className = "order-items";
    if (Array.isArray(o.items)) {
      o.items.forEach(item => {
        if (typeof item === "string") {
          items.appendChild(line(item));
        } else {
          const q = item.qty || item.quantity || 1;
          const p = Number(item.price) || 0;
          items.appendChild(line(
            (item.name || item.title || "Item") + " × " + q + (p ? " = ₹" + p * q : "")
          ));
        }
      });
    }

    const total = document.createElement("div");
    total.className = "total";
    total.textContent = "Total: ₹" + (o.total ?? 0) + " · 💵 Cash";

    card.append(items, total);

    const actions = document.createElement("div");
    actions.className = "actions";

    if (status === "pending") {
      const accept = document.createElement("button");
      accept.className = "accept";
      accept.textContent = "Accept Order";
      accept.addEventListener("click", () => changeStatus(o.id, "accepted"));
      actions.appendChild(accept);
    }

    if (status === "accepted") {
      const complete = document.createElement("button");
      complete.className = "complete";
      complete.textContent = "Mark Completed";
      complete.addEventListener("click", () => changeStatus(o.id, "completed"));
      actions.appendChild(complete);
    }

    card.appendChild(actions);
    orderList.appendChild(card);
  });
}

async function changeStatus(id, status) {
  try {
    await updateDoc(doc(db, "orders", id), { status });
  } catch (error) {
    message.textContent = "Status नहीं बदला। दोबारा कोशिश करें।";
  }
}

document.querySelectorAll(".filter button").forEach(button => {
  button.addEventListener("click", () => {
    currentFilter = button.dataset.filter;
    document.querySelectorAll(".filter button").forEach(b =>
      b.classList.remove("active")
    );
    button.classList.add("active");
    renderOrders();
  });
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
  }
