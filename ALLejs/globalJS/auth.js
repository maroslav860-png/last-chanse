document.querySelectorAll("[data-password-toggle]").forEach((button) => {
        button.addEventListener("click", () => {
          const field = button.closest(".auth-password").querySelector("input");
          const showPassword = field.type === "password";
          field.type = showPassword ? "text" : "password";
          button.setAttribute("aria-pressed", String(showPassword));
          button.setAttribute("aria-label", showPassword ? "Скрыть пароль" : "Показать пароль");
          button.querySelector(".auth-password__slash").style.display = showPassword ? "none" : "";
        });
      });
