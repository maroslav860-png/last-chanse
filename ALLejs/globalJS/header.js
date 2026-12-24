(() => {
      const modal = document.querySelector("[data-booking-modal]");
      const form = document.querySelector("#booking-form");
      if (!modal || !form) return;
      const checkIn = document.querySelector("#booking-check-in");
      const checkOut = document.querySelector("#booking-check-out");
      const calendar = document.querySelector("[data-booking-calendar]");
      const total = document.querySelector("[data-booking-total]");
      const message = document.querySelector("[data-booking-message]");
      let visibleMonth = new Date();
      visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
      let selectedRoom = document.querySelector("[data-booking-rooms] [data-room-id].is-selected")
        || document.querySelector("[data-booking-rooms] [data-room-id]");
      let rangeStart = null;
      let rangeEnd = null;
      let occupiedDates = new Set();

      async function loadAvailability(roomId) {
        try {
          const response = await fetch(`/booking/availability?roomId=${encodeURIComponent(roomId)}`);
          if (!response.ok) return;
          const data = await response.json();
          occupiedDates = new Set(data.occupiedDates || []);
          renderCalendar();
        } catch {
          occupiedDates = new Set();
          renderCalendar();
        }
      }

      const toIso = (date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");
        return `${year}-${month}-${day}`;
      };

      const fromIso = (value) => value ? new Date(`${value}T12:00:00`) : null;
      const formatMoney = (value) => `${value.toLocaleString("ru-RU")} ₽`;

      function showBookingMessage(text, isError = false) {
        message.textContent = text;
        message.classList.toggle("is-error", isError);
        message.classList.remove("is-visible");
        void message.offsetWidth;
        message.classList.add("is-visible");
      }

      function clearBookingMessage() {
        message.textContent = "";
        message.classList.remove("is-visible", "is-error");
      }

      function updateTotal() {
        const start = fromIso(checkIn.value);
        const end = fromIso(checkOut.value);
        const nights = start && end ? Math.ceil((end - start) / 86400000) : 0;
        const price = Number(selectedRoom?.dataset.roomPrice || 0);
        total.textContent = nights > 0 ? formatMoney(price * nights) : formatMoney(price);
      }

      function renderMonth(month) {
        const title = month.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
        const first = new Date(month.getFullYear(), month.getMonth(), 1);
        const startOffset = (first.getDay() + 6) % 7;
        const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        let html = `<div class="booking-calendar__month"><h3 class="booking-calendar__title">${title}</h3>
          <div class="booking-calendar__week"><span>Пн</span><span>Вт</span><span>Ср</span><span>Чт</span><span>Пт</span><span>Сб</span><span>Вс</span></div>
          <div class="booking-calendar__grid">`;
        for (let i = 0; i < startOffset; i++) html += '<span></span>';
        for (let day = 1; day <= daysInMonth; day++) {
          const date = new Date(month.getFullYear(), month.getMonth(), day);
          const iso = toIso(date);
          const classes = ["booking-calendar__day"];
          if (date >= today && occupiedDates.has(iso)) classes.push("is-booked");
          if (date >= today && !occupiedDates.has(iso)) classes.push("is-available");
          if (iso === checkIn.value || iso === checkOut.value) classes.push("is-selected");
          if (rangeStart && rangeEnd && date >= rangeStart && date <= rangeEnd) classes.push("is-range");
          const unavailable = date < today;
          const statusLabel = occupiedDates.has(iso) ? "Эта дата уже забронирована" : "Дата свободна";
          html += `<button class="${classes.join(" ")}" type="button" data-calendar-date="${iso}" aria-label="${day} ${month.toLocaleDateString("ru-RU", { month: "long" })}: ${statusLabel}" title="${statusLabel}" ${unavailable ? "disabled" : ""}>${day}</button>`;
        }
        html += "</div></div>";
        return html;
      }

      function renderCalendar() {
        const nextMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
        calendar.innerHTML = renderMonth(visibleMonth) + renderMonth(nextMonth);
      }

      function openModal() {
        clearBookingMessage();
        modal.classList.add("is-open");
        modal.setAttribute("aria-hidden", "false");
        document.body.style.overflow = "hidden";
        renderCalendar();
        checkIn.focus();
      }

      function closeModal() {
        modal.classList.remove("is-open");
        modal.setAttribute("aria-hidden", "true");
        document.body.style.overflow = "";
      }

      const roomsBookingForm = document.querySelector("#rooms-booking");
      if (roomsBookingForm) {
        roomsBookingForm.addEventListener("submit", (event) => {
          event.preventDefault();
          event.stopImmediatePropagation();

          checkIn.value = roomsBookingForm.elements.checkIn.value;
          checkOut.value = roomsBookingForm.elements.checkOut.value;
          form.elements.adults.value = roomsBookingForm.elements.adults.value;
          form.elements.children.value = roomsBookingForm.elements.children.value;

          const roomButton = document.querySelector(`[data-booking-rooms] [data-room-id="${roomsBookingForm.elements.roomId.value}"]`);
          if (roomButton) roomButton.click();

          rangeStart = fromIso(checkIn.value);
          rangeEnd = fromIso(checkOut.value);
          renderCalendar();
          updateTotal();
          openModal();
        }, true);
      }

      document.querySelectorAll("[data-scroll-booking]").forEach((button) => {
        button.addEventListener("click", () => {
          const bookingForm = document.querySelector("#rooms-booking");
          if (bookingForm) {
            bookingForm.scrollIntoView({ behavior: "smooth", block: "center" });
            window.setTimeout(() => bookingForm.querySelector("input, select")?.focus(), 500);
          } else {
            window.location.href = "/#rooms";
          }
        });
      });
      document.querySelectorAll("[data-open-room-booking]").forEach((button) => {
        button.addEventListener("click", () => {
          openModal();
          const roomId = button.dataset.openRoomBooking;
          const roomButton = document.querySelector(`[data-booking-rooms] [data-room-id="${roomId}"]`);
          if (roomButton) roomButton.click();
        });
      });

      if (selectedRoom) loadAvailability(selectedRoom.dataset.roomId);
      document.querySelector("[data-close-booking]").addEventListener("click", closeModal);
      modal.addEventListener("click", (event) => { if (event.target === modal) closeModal(); });
      document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeModal(); });

      document.querySelector("[data-calendar-prev]").addEventListener("click", () => {
        visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() - 1, 1);
        renderCalendar();
      });
      document.querySelector("[data-calendar-next]").addEventListener("click", () => {
        visibleMonth = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 1);
        renderCalendar();
      });

      calendar.addEventListener("click", (event) => {
        const button = event.target.closest("[data-calendar-date]");
        if (!button || button.disabled) return;
        const date = fromIso(button.dataset.calendarDate);
        if (occupiedDates.has(button.dataset.calendarDate)) {
          showBookingMessage("На эту дату уже есть бронь. Выберите другую.", true);
          return;
        }
        if (!rangeStart || rangeEnd) {
          rangeStart = date;
          rangeEnd = null;
          checkIn.value = button.dataset.calendarDate;
          checkOut.value = "";
          clearBookingMessage();
        } else {
          if (date <= rangeStart) {
            rangeStart = date;
            checkIn.value = button.dataset.calendarDate;
            checkOut.value = "";
            clearBookingMessage();
          } else {
            for (let cursor = new Date(rangeStart); cursor < date; cursor.setDate(cursor.getDate() + 1)) {
              if (occupiedDates.has(toIso(cursor))) {
                showBookingMessage("В выбранном диапазоне есть занятые даты. Выберите другие даты.", true);
                return;
              }
            }
            rangeEnd = date;
            checkOut.value = button.dataset.calendarDate;
            clearBookingMessage();
          }
        }
        renderCalendar();
        updateTotal();
      });

      document.querySelectorAll("[data-booking-rooms] [data-room-id]").forEach((button) => {
        button.addEventListener("click", () => {
          document.querySelectorAll("[data-booking-rooms] [data-room-id]").forEach((item) => item.classList.remove("is-selected"));
          button.classList.add("is-selected");
          selectedRoom = button;
          form.elements.roomId.value = button.dataset.roomId;
          loadAvailability(button.dataset.roomId);
          updateTotal();
        });
      });

      [checkIn, checkOut].forEach((input) => input.addEventListener("change", () => {
        rangeStart = fromIso(checkIn.value);
        rangeEnd = fromIso(checkOut.value);
        renderCalendar();
        updateTotal();
      }));

      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const dayAfter = new Date();
      dayAfter.setDate(dayAfter.getDate() + 2);
      checkIn.value = toIso(tomorrow);
      checkOut.value = toIso(dayAfter);
      rangeStart = tomorrow;
      rangeEnd = dayAfter;
      renderCalendar();
      updateTotal();

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        clearBookingMessage();
        const response = await fetch("/booking", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "X-Requested-With": "XMLHttpRequest" },
          body: new URLSearchParams(new FormData(form)),
        });
        if (response.ok) {
          window.location.href = "/my-bookings?created=1";
        } else {
          const data = await response.json().catch(() => null);
          showBookingMessage(data?.error || "Проверьте даты и заполните все поля.", true);
        }
      });
    })();
