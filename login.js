const PASSWORD = "Funom@123"; 


if (sessionStorage.getItem("adminAuth") === "yes") location.replace("admin.html");

document.getElementById("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  if (document.getElementById("password").value === PASSWORD) {
    sessionStorage.setItem("adminAuth", "yes");
    location.href = "admin.html";
  } else {
    document.getElementById("loginErr").textContent = "Wrong password. Try again.";
  }
});
