(() => {
      const form = document.querySelector("#rooms-booking");
      if (!form) return;
      const checkIn = form.querySelector("#rooms-check-in");
      const checkOut = form.querySelector("#rooms-check-out");
      const room = form.querySelector("#rooms-room");
      const total = form.querySelector("[data-rooms-total]");
      const message = document.createElement("p");
      message.style.margin = "12px 0 0";
      message.style.color = "#39743a";
      message.style.fontWeight = "700";
      form.appendChild(message);
      const today = new Date();
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);
      const dayAfter = new Date(today);
      dayAfter.setDate(today.getDate() + 2);
      const toIso = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };
      checkIn.min = toIso(today);
      checkOut.min = toIso(tomorrow);
      checkIn.value = toIso(tomorrow);
      checkOut.value = toIso(dayAfter);

      function updateTotal() {
        const start = new Date(`${checkIn.value}T12:00:00`);
        const end = new Date(`${checkOut.value}T12:00:00`);
        const nights = Math.max(0, Math.ceil((end - start) / 86400000));
        const price = Number(room.selectedOptions[0].dataset.price);
        total.textContent = `${(nights * price).toLocaleString("ru-RU")} ₽`;
      }

      checkIn.addEventListener("change", () => {
        if (checkIn.value) {
          const nextDay = new Date(`${checkIn.value}T12:00:00`);
          nextDay.setDate(nextDay.getDate() + 1);
          checkOut.min = toIso(nextDay);
          if (!checkOut.value || checkOut.value <= checkIn.value) checkOut.value = toIso(nextDay);
        }
        updateTotal();
      });
      checkOut.addEventListener("change", updateTotal);
      room.addEventListener("change", updateTotal);
      updateTotal();

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        message.textContent = "";
        const response = await fetch("/booking", {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "X-Requested-With": "XMLHttpRequest",
          },
          body: new URLSearchParams(new FormData(form)),
        });
        if (response.ok) {
          window.location.href = "/my-bookings?created=1";
        } else {
          const data = await response.json().catch(() => null);
          message.textContent = data?.error || "Проверьте даты и заполните все поля.";
        }
      });
    })();
