(() => {
  const keys = {
    bookings: "anewtime-admin-demo-bookings",
    rooms: "anewtime-admin-demo-rooms",
  };
  const dateOffset = (days) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toISOString().slice(0, 10);
  };
  const initialRooms = [
    { id: "room-standard", name: "Стандарт", price: 4500, area: 22, guests: 2, available: 12, style: "standard" },
    { id: "room-premium", name: "Премиум", price: 7200, area: 34, guests: 3, available: 8, style: "premium" },
    { id: "room-suite", name: "Люкс", price: 11800, area: 48, guests: 4, available: 4, style: "suite" },
  ];
  const initialBookings = [
    { id: "b-1042", name: "Мария Соколова", email: "maria.sokolova@mail.ru", roomId: "room-premium", roomName: "Премиум", checkIn: dateOffset(1), checkOut: dateOffset(5), guests: 2, price: 28800, status: "Подтверждено" },
    { id: "b-1041", name: "Дмитрий Волков", email: "d.volkov@mail.ru", roomId: "room-standard", roomName: "Стандарт", checkIn: dateOffset(2), checkOut: dateOffset(4), guests: 1, price: 9000, status: "Ожидает" },
    { id: "b-1040", name: "Анна Петрова", email: "anna.petrova@mail.ru", roomId: "room-suite", roomName: "Люкс", checkIn: dateOffset(3), checkOut: dateOffset(8), guests: 3, price: 59000, status: "Подтверждено" },
    { id: "b-1039", name: "Иван Смирнов", email: "ivan.smirnov@mail.ru", roomId: "room-standard", roomName: "Стандарт", checkIn: dateOffset(-4), checkOut: dateOffset(-2), guests: 2, price: 9000, status: "Отменено" },
    { id: "b-1038", name: "Екатерина Орлова", email: "e.orlova@mail.ru", roomId: "room-premium", roomName: "Премиум", checkIn: dateOffset(7), checkOut: dateOffset(10), guests: 2, price: 21600, status: "Подтверждено" },
  ];

  const load = (key, fallback) => {
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return fallback.map((item) => ({ ...item }));
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) throw new TypeError(`Invalid ${key} data`);
      return parsed;
    } catch (error) {
      console.error(`Не удалось загрузить демо-данные (${key}).`, error);
      return fallback.map((item) => ({ ...item }));
    }
  };
  let rooms = load(keys.rooms, initialRooms);
  let bookings = load(keys.bookings, initialBookings);
  let activeFilter = "all";
  let toastTimer;

  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const money = (value) => `${Number(value || 0).toLocaleString("ru-RU")} ₽`;
  const formatDate = (value) => {
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("ru-RU", { day: "2-digit", month: "short" }).replace(".", "");
  };
  const initials = (name) => String(name || "").split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  const persist = () => {
    try {
      localStorage.setItem(keys.rooms, JSON.stringify(rooms));
      localStorage.setItem(keys.bookings, JSON.stringify(bookings));
    } catch (error) {
      console.error("Не удалось сохранить демо-данные.", error);
      showToast("Не удалось сохранить изменения в браузере.");
    }
  };
  const showToast = (message) => {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
  };
  const statusClass = (status) => status === "Подтверждено" ? "confirmed" : status === "Ожидает" ? "pending" : "cancelled";
  const bookingRow = (booking, withGuests = false) => `
    <tr>
      <td><div class="guest-cell"><span class="guest-avatar">${escapeHtml(initials(booking.name))}</span><span><strong>${escapeHtml(booking.name)}</strong><small>${escapeHtml(booking.email)}</small></span></div></td>
      <td><span class="room-name">${escapeHtml(booking.roomName)}</span></td>
      <td>${escapeHtml(formatDate(booking.checkIn))} — ${escapeHtml(formatDate(booking.checkOut))}</td>
      ${withGuests ? `<td>${escapeHtml(booking.guests)} чел.</td>` : ""}
      <td><span class="price-cell">${escapeHtml(money(booking.price))}</span></td>
      <td><span class="status status--${statusClass(booking.status)}">${escapeHtml(booking.status)}</span></td>
      <td>${booking.status === "Ожидает" ? `<button class="row-action" type="button" data-confirm-booking="${escapeHtml(booking.id)}" aria-label="Подтвердить бронирование">✓</button>` : ""}</td>
    </tr>`;

  function renderBookings() {
    const sorted = [...bookings].reverse();
    byId("recentBookings").innerHTML = sorted.slice(0, 4).map((booking) => bookingRow(booking)).join("");
    const query = byId("bookingSearch").value.trim().toLocaleLowerCase("ru");
    const filtered = sorted.filter((booking) =>
      (activeFilter === "all" || booking.status === activeFilter) &&
      `${booking.name} ${booking.email} ${booking.roomName}`.toLocaleLowerCase("ru").includes(query),
    );
    byId("allBookings").innerHTML = filtered.map((booking) => bookingRow(booking, true)).join("");
    byId("bookingEmpty").hidden = filtered.length !== 0;
    byId("navBookingCount").textContent = String(bookings.filter((booking) => booking.status === "Ожидает").length);
  }

  function renderRooms() {
    byId("roomsGrid").innerHTML = rooms.map((room) => `
      <article class="room-card">
        <div class="room-art room-art--${escapeHtml(room.style || "standard")}"><span class="room-art-label">${escapeHtml(room.area)} м² · до ${escapeHtml(room.guests)} гостей</span></div>
        <div class="room-card-content">
          <div class="room-card-top"><div><h3>${escapeHtml(room.name)}</h3><p>Комфорт и стиль для вашего отдыха</p></div><span class="status status--confirmed">Доступен</span></div>
          <div class="room-price">${escapeHtml(money(room.price))}<small> / ночь</small></div>
          <div class="room-card-footer"><span>${escapeHtml(room.available ?? 1)} свободно сейчас</span><button class="room-delete" type="button" data-delete-room="${escapeHtml(room.id)}">Удалить</button></div>
        </div>
      </article>`).join("");
  }

  function renderGuests() {
    const guests = new Map();
    bookings.forEach((booking) => {
      const guest = guests.get(booking.email) || { name: booking.name, email: booking.email, count: 0, lastVisit: booking.checkIn };
      guest.count += 1;
      if (booking.checkIn > guest.lastVisit) guest.lastVisit = booking.checkIn;
      guests.set(booking.email, guest);
    });
    const query = byId("guestSearch").value.trim().toLocaleLowerCase("ru");
    const filtered = [...guests.values()].filter((guest) => `${guest.name} ${guest.email}`.toLocaleLowerCase("ru").includes(query));
    byId("guestsTable").innerHTML = filtered.map((guest) => `
      <tr><td><div class="guest-cell"><span class="guest-avatar">${escapeHtml(initials(guest.name))}</span><strong>${escapeHtml(guest.name)}</strong></div></td>
      <td>${escapeHtml(guest.email)}</td><td>${guest.count}</td><td>${escapeHtml(formatDate(guest.lastVisit))}</td></tr>`).join("");
    byId("guestEmpty").hidden = filtered.length !== 0;
  }

  function renderStats() {
    const active = bookings.filter((booking) => booking.status !== "Отменено");
    const revenue = active.reduce((sum, booking) => sum + Number(booking.price || 0), 0);
    const occupied = Math.min(active.length, rooms.reduce((sum, room) => sum + Number(room.available || 1), 0));
    const total = rooms.reduce((sum, room) => sum + Number(room.available || 1), 0);
    byId("statRooms").textContent = String(rooms.length);
    byId("statBookings").textContent = String(bookings.length);
    byId("statRevenue").textContent = money(revenue);
    byId("chartRevenue").textContent = money(revenue);
    byId("statGuests").textContent = String(new Set(bookings.map((booking) => booking.email)).size);
    byId("occupiedRooms").textContent = String(occupied);
    byId("availableRooms").textContent = String(Math.max(total - occupied, 0));
    byId("occupancyTotal").textContent = String(total);
    byId("occupancyValue").textContent = `${total ? Math.round((occupied / total) * 100) : 0}%`;
    const now = new Date();
    byId("todayLabel").textContent = now.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
    byId("overviewDate").textContent = now.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" }).toLocaleUpperCase("ru");
    const occupancy = total ? Math.min((occupied / total) * 100, 100) : 0;
    document.querySelector(".donut-chart").style.setProperty("--occupied", `${occupancy}%`);
    document.querySelector(".donut-chart").style.setProperty("--cleaning", `${Math.min(15, 100 - occupancy)}%`);
  }

  function navigate(page) {
    document.querySelectorAll(".page-section").forEach((section) => section.classList.toggle("is-visible", section.id === `page-${page}`));
    document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("is-active", button.dataset.page === page));
    const section = byId(`page-${page}`);
    byId("currentPageLabel").textContent = section?.dataset.title || "Обзор";
    byId("sidebar").classList.remove("is-open");
    byId("mobileMenu").setAttribute("aria-expanded", "false");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openModal() {
    byId("roomModal").hidden = false;
    byId("roomForm").elements.name.focus();
  }
  function closeModal() {
    byId("roomModal").hidden = true;
    byId("roomForm").reset();
  }

  document.querySelectorAll(".nav-link").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.page)));
  document.querySelectorAll("[data-go-page]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.goPage)));
  document.querySelectorAll("[data-open-room]").forEach((button) => button.addEventListener("click", openModal));
  byId("mobileMenu").addEventListener("click", () => {
    const isOpen = byId("sidebar").classList.toggle("is-open");
    byId("mobileMenu").setAttribute("aria-expanded", String(isOpen));
  });
  byId("closeRoomModal").addEventListener("click", closeModal);
  byId("cancelRoom").addEventListener("click", closeModal);
  byId("roomModal").addEventListener("click", (event) => {
    if (event.target === byId("roomModal")) closeModal();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !byId("roomModal").hidden) closeModal();
  });
  byId("roomForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const price = Number(data.get("price"));
    const area = Number(data.get("area"));
    const guests = Number(data.get("guests"));
    if (!name || !Number.isFinite(price) || price <= 0 || !Number.isFinite(area) || area <= 0 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
      showToast("Проверьте название, цену, площадь и вместимость номера.");
      return;
    }
    rooms.push({ id: `room-${Date.now()}`, name, price, area, guests, available: 1, style: "suite" });
    persist();
    renderRooms();
    renderStats();
    closeModal();
    showToast("Новый номер добавлен.");
  });
  document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.toggle("is-selected", tab === button));
    renderBookings();
  }));
  byId("bookingSearch").addEventListener("input", renderBookings);
  byId("guestSearch").addEventListener("input", renderGuests);
  document.addEventListener("click", (event) => {
    const confirmButton = event.target.closest("[data-confirm-booking]");
    if (confirmButton) {
      const booking = bookings.find((item) => item.id === confirmButton.dataset.confirmBooking);
      if (!booking) return;
      booking.status = "Подтверждено";
      persist();
      renderBookings();
      renderStats();
      showToast("Бронирование подтверждено.");
      return;
    }
    const deleteButton = event.target.closest("[data-delete-room]");
    if (deleteButton) {
      const room = rooms.find((item) => item.id === deleteButton.dataset.deleteRoom);
      if (!room || !window.confirm(`Удалить номер «${room.name}» из демо-каталога?`)) return;
      rooms = rooms.filter((item) => item.id !== room.id);
      persist();
      renderRooms();
      renderStats();
      showToast("Номер удалён из демо-каталога.");
    }
  });

  renderStats();
  renderRooms();
  renderBookings();
  renderGuests();
})();
