import { auth } from "/farkiya-food-junction../assets/firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

onAuthStateChanged(auth, (user) => {
  try {
    if (user) localStorage.setItem("farkiya_owner_in", "1");
    else localStorage.removeItem("farkiya_owner_in");
  } catch (e) {}
});
