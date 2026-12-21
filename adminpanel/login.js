const errorMessage = document.getElementById("loginError");
if (new URLSearchParams(window.location.search).has("error")) {
  errorMessage.hidden = false;
  document.getElementById("password").focus();
}
