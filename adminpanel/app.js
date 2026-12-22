(() => {
  let rooms = [];
  let bookings = [];
  let guests = [];
  let recentBookings = [];
  let stats = { pendingBookings: 0, revenueHistory: [] };
  let activeFilter = "all";
  let toastTimer;
  let bookingRequestSequence = 0;
  let guestRequestSequence = 0;
  let selectedRoomPhotos = [];
  let roomPhotoObjectUrls = [];
  let editingRoomId = null;

  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const money = (value) => `${Number(value || 0).toLocaleString("ru-RU")} ₽`;
  const shortMoney = (value) => `${Math.round(Number(value || 0) / 1000)}k`;
  const isImageLink = (value) => {
    const link = String(value || "").trim();
    if (!link || link.includes("\\") || link.startsWith("//")) return false;
    if (link.startsWith("/")) return true;
    try {
      const url = new URL(link);
      return url.protocol === "http:" || url.protocol === "https:";
    } catch {
      return false;
    }
  };
  const formatDate = (value) => {
    const date = new Date(`${value}T00:00:00`);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("ru-RU", { day: "2-digit", month: "short" }).replace(".", "");
  };
  const initials = (name) => String(name || "").split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase();
  const showToast = (message) => {
    const toast = byId("toast");
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
  };
  const api = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: "same-origin",
      ...options,
      headers: { "Content-Type": "application/json", ...options.headers },
    });
    let result;
    try {
      result = await response.json();
    } catch {
      throw new Error("Сервер вернул некорректный ответ.");
    }
    if (!response.ok) {
      const error = new Error(result.error || "Не удалось выполнить запрос.");
      error.status = response.status;
      error.loginUrl = result.loginUrl;
      throw error;
    }
    return result;
  };
  const handleApiError = (error) => {
    if (error.status === 401 && error.loginUrl) {
      window.location.assign(error.loginUrl);
      return;
    }
    showToast(error.message);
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
    byId("recentBookings").innerHTML = recentBookings.map((booking) => bookingRow(booking)).join("");
    byId("allBookings").innerHTML = bookings.map((booking) => bookingRow(booking, true)).join("");
    byId("bookingEmpty").hidden = bookings.length !== 0;
    byId("navBookingCount").textContent = String(stats.pendingBookings);
  }

  function renderRooms() {
    byId("roomsGrid").innerHTML = rooms.map((room) => `
      <article class="room-card">
        ${renderRoomPhotos(room)}
        <div class="room-card-content">
          <div class="room-card-top"><div><h3>${escapeHtml(room.name)}</h3><p>${escapeHtml(room.summary || "Комфорт и стиль для вашего отдыха")}</p></div><span class="status status--${room.hasBookingToday ? "pending" : "confirmed"}">${room.hasBookingToday ? "Есть бронь сегодня" : "Нет брони сегодня"}</span></div>
          <div class="room-price">${escapeHtml(money(room.price))}<small> / ночь</small></div>
          <div class="room-card-footer"><span>Категория номера</span><div class="room-card-actions"><button class="room-edit" type="button" data-edit-room="${escapeHtml(room.id)}">Изменить</button><button class="room-delete" type="button" data-delete-room="${escapeHtml(room.id)}">Удалить</button></div></div>
        </div>
      </article>`).join("");
  }

  function renderRoomPhotos(room) {
    const photos = [...new Set([room.image, ...(Array.isArray(room.photos) ? room.photos : [])]
      .filter(isImageLink))].slice(0, 5);
    if (!photos.length) {
      return `<div class="room-gallery room-gallery--empty"><span>Для номера ещё не добавили фото</span></div>`;
    }

    const layoutClass = photos.length === 1 ? " room-gallery--single" : photos.length === 2 ? " room-gallery--double" : "";
    return `<div class="room-gallery${layoutClass}">
      ${photos.map((photo, index) => `
        <a class="room-photo" href="${escapeHtml(photo)}" target="_blank" rel="noopener noreferrer" aria-label="Открыть фото номера «${escapeHtml(room.name)}», ${index + 1}">
          <img src="${escapeHtml(photo)}" alt="${escapeHtml(room.name)} — фото ${index + 1}" loading="lazy">
        </a>`).join("")}
    </div>`;
  }

  function renderGuests() {
    byId("guestsTable").innerHTML = guests.map((guest) => `
      <tr><td><div class="guest-cell"><span class="guest-avatar">${escapeHtml(initials(guest.name))}</span><strong>${escapeHtml(guest.name)}</strong></div></td>
      <td>${escapeHtml(guest.email)}</td><td>${guest.count}</td><td>${escapeHtml(formatDate(guest.lastVisit))}</td></tr>`).join("");
    byId("guestEmpty").hidden = guests.length !== 0;
  }

  function renderStats() {
    const {
      rooms: roomCount,
      bookings: bookingCount,
      revenue,
      guests: guestCount,
      occupied,
      available,
      total,
      revenueHistory,
    } = stats;
    byId("statRooms").textContent = String(roomCount);
    byId("statBookings").textContent = String(bookingCount);
    byId("statRevenue").textContent = money(revenue);
    byId("chartRevenue").textContent = money(
      revenueHistory.reduce((sum, month) => sum + Number(month.revenue || 0), 0),
    );
    byId("statGuests").textContent = String(guestCount);
    byId("occupiedRooms").textContent = String(occupied);
    byId("availableRooms").textContent = String(available);
    byId("occupancyTotal").textContent = String(total);
    byId("occupancyValue").textContent = `${total ? Math.round((occupied / total) * 100) : 0}%`;
    const now = new Date();
    byId("todayLabel").textContent = now.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
    byId("overviewDate").textContent = now.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" }).toLocaleUpperCase("ru");
    const occupancy = total ? Math.min((occupied / total) * 100, 100) : 0;
    document.querySelector(".donut-chart").style.setProperty("--occupied", `${occupancy}%`);
    renderRevenueChart(revenueHistory);
  }

  function renderRevenueChart(history) {
    const values = history.map((month) => Number(month.revenue || 0));
    const max = Math.max(...values, 1);
    const points = values.map((value, index) => ({
      x: values.length > 1 ? (index / (values.length - 1)) * 700 : 350,
      y: 202 - (value / max) * 180,
    }));
    const line = points.map(({ x, y }, index) => `${index ? "L" : "M"}${x} ${y}`).join(" ");
    const area = `${line} L700 202 L0 202 Z`;
    document.querySelector(".chart-line").setAttribute("d", line);
    document.querySelector(".chart-area").setAttribute("d", area);
    const lastPoint = points[points.length - 1] || { x: 700, y: 202 };
    document.querySelector(".chart-dot").setAttribute("cx", String(lastPoint.x));
    document.querySelector(".chart-dot").setAttribute("cy", String(lastPoint.y));
    document.querySelectorAll(".chart-x-labels span").forEach((label, index) => {
      label.textContent = history[index]?.month || "—";
    });
    document.querySelectorAll(".chart-y-labels span").forEach((label, index) => {
      label.textContent = `₽ ${shortMoney(max * (1 - index / 4))}`;
    });
  }

  async function refreshDashboard() {
    const result = await api("/api/admin/dashboard");
    stats = result.stats;
    recentBookings = result.recentBookings;
    renderStats();
    renderBookings();
  }

  async function refreshRooms() {
    const result = await api("/api/admin/rooms");
    rooms = result.rooms;
    renderRooms();
  }

  async function refreshBookings() {
    const requestSequence = ++bookingRequestSequence;
    const params = new URLSearchParams({
      status: activeFilter,
      search: byId("bookingSearch").value.trim(),
    });
    const result = await api(`/api/admin/bookings?${params}`);
    if (requestSequence !== bookingRequestSequence) return;
    bookings = result.bookings;
    renderBookings();
  }

  async function refreshGuests() {
    const requestSequence = ++guestRequestSequence;
    const params = new URLSearchParams({ search: byId("guestSearch").value.trim() });
    const result = await api(`/api/admin/guests?${params}`);
    if (requestSequence !== guestRequestSequence) return;
    guests = result.guests;
    renderGuests();
  }

  async function initialize() {
    const [session, dashboard, roomsResult, bookingsResult, guestsResult] = await Promise.all([
      api("/api/admin/session"),
      api("/api/admin/dashboard"),
      api("/api/admin/rooms"),
      api("/api/admin/bookings"),
      api("/api/admin/guests"),
    ]);
    const name = session.user.name || session.user.email || "Администратор";
    const adminInitials = initials(name) || "А";
    byId("adminName").textContent = name;
    byId("sidebarAdminName").textContent = name;
    byId("sidebarAdminEmail").textContent = session.user.email;
    byId("sidebarAdminInitials").textContent = adminInitials;
    byId("topbarAdminInitials").textContent = adminInitials;
    stats = dashboard.stats;
    recentBookings = dashboard.recentBookings;
    rooms = roomsResult.rooms;
    bookings = bookingsResult.bookings;
    guests = guestsResult.guests;
    renderStats();
    renderRooms();
    renderBookings();
    renderGuests();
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
    editingRoomId = null;
    byId("roomForm").reset();
    selectedRoomPhotos = [];
    byId("roomPhotosInput").value = "";
    renderRoomPhotoPreviews();
    byId("roomModalTitle").textContent = "Добавить номер";
    byId("roomFormSubmit").textContent = "Добавить номер";
    byId("roomModal").hidden = false;
    byId("roomForm").elements.name.focus();
  }

  function openRoomEditor(room) {
    editingRoomId = room.id;
    selectedRoomPhotos = [];
    byId("roomPhotosInput").value = "";
    byId("roomForm").reset();
    const form = byId("roomForm");
    const photos = [...new Set([room.image, ...(Array.isArray(room.photos) ? room.photos : [])]
      .filter(isImageLink))];
    form.elements.name.value = room.name || "";
    form.elements.price.value = room.price ?? "";
    form.elements.area.value = room.area ?? "";
    form.elements.guests.value = room.guests ?? 2;
    form.elements.summary.value = room.summary || "";
    form.elements.description.value = room.description || "";
    form.elements.amenities.value = Array.isArray(room.amenities) ? room.amenities.join(", ") : "";
    form.elements.image.value = photos[0] || "";
    form.elements.photos.value = photos.slice(1).join("\n");
    renderRoomPhotoPreviews();
    byId("roomModalTitle").textContent = "Редактировать номер";
    byId("roomFormSubmit").textContent = "Сохранить изменения";
    byId("roomModal").hidden = false;
    form.elements.name.focus();
  }

  function closeModal() {
    byId("roomModal").hidden = true;
    byId("roomForm").reset();
    selectedRoomPhotos = [];
    editingRoomId = null;
    byId("roomPhotosInput").value = "";
    byId("roomModalTitle").textContent = "Добавить номер";
    byId("roomFormSubmit").textContent = "Добавить номер";
    renderRoomPhotoPreviews();
  }

  function renderRoomPhotoPreviews() {
    roomPhotoObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    roomPhotoObjectUrls = [];
    const preview = byId("roomPhotoPreview");
    preview.innerHTML = selectedRoomPhotos.map((file, index) => {
      const url = URL.createObjectURL(file);
      roomPhotoObjectUrls.push(url);
      return `<div class="photo-picker__preview">
        <img src="${url}" alt="Выбранное фото ${index + 1}">
        <button class="photo-picker__remove" type="button" data-remove-room-photo="${index}" aria-label="Удалить фото ${index + 1}">×</button>
      </div>`;
    }).join("") + `<button class="photo-picker__add" id="addRoomPhoto" type="button" aria-label="Добавить фотографии">
      <span aria-hidden="true">＋</span><small>Добавить фото</small>
    </button>`;
    byId("addRoomPhoto").addEventListener("click", () => byId("roomPhotosInput").click());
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
  byId("addRoomPhoto").addEventListener("click", () => byId("roomPhotosInput").click());
  byId("roomPhotosInput").addEventListener("change", (event) => {
    const files = [...event.currentTarget.files];
    const validTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const validFiles = files.filter((file) => validTypes.has(file.type) && file.size > 0 && file.size <= 4 * 1024 * 1024);
    if (validFiles.length !== files.length) {
      showToast("Выберите JPG, PNG или WebP размером не более 4 МБ.");
    }
    const remaining = 20 - selectedRoomPhotos.length;
    if (validFiles.length > remaining) {
      showToast("Можно добавить не более 20 фотографий.");
    }
    selectedRoomPhotos = [...selectedRoomPhotos, ...validFiles.slice(0, remaining)];
    renderRoomPhotoPreviews();
    event.currentTarget.value = "";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !byId("roomModal").hidden) closeModal();
  });
  byId("roomForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") || "").trim();
    const price = Number(data.get("price"));
    const area = Number(data.get("area"));
    const guests = Number(data.get("guests"));
    const image = String(data.get("image") || "").trim();
    const photoLinks = String(data.get("photos") || "")
      .split(/\r?\n/)
      .map((photo) => photo.trim())
      .filter(Boolean);
    const summary = String(data.get("summary") || "").trim();
    const description = String(data.get("description") || "").trim();
    const amenities = String(data.get("amenities") || "").trim();
    if (!name || !Number.isFinite(price) || price <= 0 || !Number.isFinite(area) || area <= 0 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
      showToast("Проверьте название, цену, площадь и вместимость номера.");
      return;
    }
    if ((image && !isImageLink(image)) || photoLinks.some((photo) => !isImageLink(photo))) {
      showToast("Укажите для фото ссылку, начинающуюся с / или https://.");
      return;
    }
    if (Number(Boolean(image)) + photoLinks.length + selectedRoomPhotos.length > 20) {
      showToast("Можно добавить не более 20 фотографий.");
      return;
    }
    try {
      const uploadedPhotos = await Promise.all(selectedRoomPhotos.map((file) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error(`Не удалось прочитать файл «${file.name}».`));
        reader.readAsDataURL(file);
      })));
      const roomId = editingRoomId;
      await api(roomId ? `/api/admin/rooms/${encodeURIComponent(roomId)}` : "/api/admin/rooms", {
        method: roomId ? "PATCH" : "POST",
        body: JSON.stringify({
          name, price, area, guests, image, photos: [...photoLinks, ...uploadedPhotos],
          summary, description, amenities,
        }),
      });
      await Promise.all([refreshRooms(), refreshDashboard()]);
      closeModal();
      showToast(roomId ? "Изменения номера сохранены." : "Новый номер добавлен.");
    } catch (error) {
      handleApiError(error);
    }
  });
  document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", async () => {
    activeFilter = button.dataset.filter;
    document.querySelectorAll(".filter-tab").forEach((tab) => tab.classList.toggle("is-selected", tab === button));
    try {
      await refreshBookings();
    } catch (error) {
      handleApiError(error);
    }
  }));
  byId("bookingSearch").addEventListener("input", () => refreshBookings().catch(handleApiError));
  byId("guestSearch").addEventListener("input", () => refreshGuests().catch(handleApiError));
  document.addEventListener("click", (event) => {
    const removePhotoButton = event.target.closest("[data-remove-room-photo]");
    if (removePhotoButton) {
      selectedRoomPhotos.splice(Number(removePhotoButton.dataset.removeRoomPhoto), 1);
      renderRoomPhotoPreviews();
      return;
    }
    const confirmButton = event.target.closest("[data-confirm-booking]");
    if (confirmButton) {
      api(`/api/admin/bookings/${encodeURIComponent(confirmButton.dataset.confirmBooking)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "confirmed" }),
      }).then(() => Promise.all([refreshBookings(), refreshDashboard()]))
        .then(() => showToast("Бронирование подтверждено."))
        .catch(handleApiError);
      return;
    }
    const editButton = event.target.closest("[data-edit-room]");
    if (editButton) {
      const room = rooms.find((item) => item.id === editButton.dataset.editRoom);
      if (room) openRoomEditor(room);
      return;
    }
    const deleteButton = event.target.closest("[data-delete-room]");
    if (deleteButton) {
      const room = rooms.find((item) => item.id === deleteButton.dataset.deleteRoom);
      if (!room || !window.confirm(`Удалить категорию номера «${room.name}»?`)) return;
      api(`/api/admin/rooms/${encodeURIComponent(room.id)}`, { method: "DELETE" })
        .then(() => Promise.all([refreshRooms(), refreshDashboard()]))
        .then(() => showToast("Номер удалён."))
        .catch(handleApiError);
    }
  });

  initialize().catch(handleApiError);
})();
