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
  let editorRoomPhotos = [];
  let editorPhotoObjectUrls = [];
  let editingRoomId = null;
  let sharedRoomAmenityOptions = [];

  const byId = (id) => document.getElementById(id);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
  const getSelectedAmenityValues = (container) => [...container.querySelectorAll('[data-amenity-option][aria-pressed="true"]')]
    .map((button) => button.dataset.amenity);
  function renderAmenityOptions(container, selected = []) {
    const selectedAmenities = new Set(selected);
    const options = [...new Set([...sharedRoomAmenityOptions, ...selected])];
    container.innerHTML = options.map((amenity) => {
      const isSelected = selectedAmenities.has(amenity);
      return `
      <div class="amenity-option-wrap">
        <button class="amenity-option" type="button" data-amenity-option data-amenity="${escapeHtml(amenity)}" aria-pressed="${isSelected}" aria-expanded="false">
          ${escapeHtml(amenity)}
        </button>
        <div class="amenity-option-menu" hidden>
          ${isSelected
    ? `<button type="button" data-edit-room-amenity>Редактировать</button><button type="button" data-remove-room-amenity>Удалить из номера</button>`
    : '<button type="button" data-add-room-amenity>Добавить в номер</button>'}
          <button type="button" data-delete-room-amenity>Удалить из удобств</button>
        </div>
      </div>`;
    }).join("") + `
      <button class="amenity-option-add" type="button" data-add-custom-amenity aria-label="Добавить своё удобство" title="Добавить своё удобство">＋</button>`;
  }
  function closeAmenityMenus(except = null) {
    document.querySelectorAll(".amenity-option-menu:not([hidden])").forEach((menu) => {
      if (menu === except) return;
      menu.hidden = true;
      menu.closest(".amenity-option-wrap").querySelector("[data-amenity-option]").setAttribute("aria-expanded", "false");
    });
  }
  async function addCustomAmenity(picker) {
    const value = picker.querySelector(".amenity-custom-input").value.trim();
    if (!value) return;

    const optionButtons = [...picker.querySelectorAll("[data-amenity-option]")];
    const selected = getSelectedAmenityValues(picker);
    if (selected.length >= 20 && !selected.some((amenity) => amenity.toLocaleLowerCase("ru") === value.toLocaleLowerCase("ru"))) {
      showToast("Можно выбрать не более 20 удобств.");
      return;
    }

    const availableOptions = [...sharedRoomAmenityOptions, ...optionButtons.map((button) => button.dataset.amenity)];
    let amenity = availableOptions.find((option) => option.toLocaleLowerCase("ru") === value.toLocaleLowerCase("ru"));
    if (!amenity) {
      try {
        const result = await api("/api/admin/room-amenities", {
          method: "POST",
          body: JSON.stringify({ name: value }),
        });
        amenity = result.amenity.name;
        sharedRoomAmenityOptions = result.amenities;
      } catch (error) {
        handleApiError(error);
        return;
      }
    }
    if (!selected.some((item) => item.toLocaleLowerCase("ru") === amenity.toLocaleLowerCase("ru"))) {
      selected.push(amenity);
    }
    document.querySelectorAll("[data-amenity-picker]").forEach((container) => {
      const currentSelection = container === picker
        ? selected
        : getSelectedAmenityValues(container);
      renderAmenityOptions(container, currentSelection);
    });
  }
  function editRoomAmenity(button) {
    const option = button.closest(".amenity-option-wrap");
    const amenity = option.querySelector("[data-amenity-option]").dataset.amenity;
    option.dataset.originalAmenity = amenity;
    option.innerHTML = `
      <div class="amenity-edit-form" data-room-amenity-edit>
        <input class="amenity-edit-input" type="text" maxlength="60" value="${escapeHtml(amenity)}" aria-label="Новое название удобства">
        <button class="amenity-custom-submit" type="button" data-save-room-amenity>Сохранить</button>
        <button class="amenity-custom-cancel" type="button" data-cancel-room-amenity aria-label="Отмена">×</button>
      </div>`;
    option.querySelector(".amenity-edit-input").focus();
    option.querySelector(".amenity-edit-input").select();
  }
  async function saveRoomAmenityEdit(button) {
    const option = button.closest(".amenity-option-wrap");
    const picker = button.closest("[data-amenity-picker]");
    const original = option.dataset.originalAmenity;
    const value = option.querySelector(".amenity-edit-input").value.trim();
    if (!value) {
      showToast("Введите название удобства.");
      return;
    }
    if (value.length > 60) {
      showToast("Название удобства должно быть не длиннее 60 символов.");
      return;
    }

    const selected = getSelectedAmenityValues(picker);
    if (value.toLocaleLowerCase("ru") === original.toLocaleLowerCase("ru")) {
      selected.push(original);
    } else {
      let amenity = [...sharedRoomAmenityOptions]
        .find((item) => item.toLocaleLowerCase("ru") === value.toLocaleLowerCase("ru"));
      if (!amenity) {
        try {
          const result = await api("/api/admin/room-amenities", {
            method: "POST",
            body: JSON.stringify({ name: value }),
          });
          amenity = result.amenity.name;
          sharedRoomAmenityOptions = result.amenities;
        } catch (error) {
          handleApiError(error);
          return;
        }
      }
      if (!selected.some((item) => item.toLocaleLowerCase("ru") === amenity.toLocaleLowerCase("ru"))) {
        selected.push(amenity);
      }
    }

    document.querySelectorAll("[data-amenity-picker]").forEach((container) => {
      const currentSelection = container === picker
        ? selected
        : getSelectedAmenityValues(container);
      renderAmenityOptions(container, currentSelection);
    });
  }
  async function deleteRoomAmenity(button) {
    const option = button.closest(".amenity-option-wrap");
    const name = option.querySelector("[data-amenity-option]").dataset.amenity;
    if (!window.confirm(`Удалить «${name}» из общего списка удобств и из всех номеров?`)) return;

    let result;
    try {
      result = await api(`/api/admin/room-amenities/${encodeURIComponent(name)}`, { method: "DELETE" });
      sharedRoomAmenityOptions = result.amenities;
      document.querySelectorAll("[data-amenity-picker]").forEach((picker) => {
        const selected = getSelectedAmenityValues(picker)
          .filter((amenity) => amenity.toLocaleLowerCase("ru") !== name.toLocaleLowerCase("ru"));
        renderAmenityOptions(picker, selected);
      });
      showToast("Удобство удалено из общего списка и всех номеров.");
    } catch (error) {
      handleApiError(error);
      return;
    }

    try {
      await refreshRooms();
    } catch (error) {
      handleApiError(error);
    }
  }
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
    const [session, dashboard, roomsResult, bookingsResult, guestsResult, amenitiesResult] = await Promise.all([
      api("/api/admin/session"),
      api("/api/admin/dashboard"),
      api("/api/admin/rooms"),
      api("/api/admin/bookings"),
      api("/api/admin/guests"),
      api("/api/admin/room-amenities"),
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
    sharedRoomAmenityOptions = amenitiesResult.amenities;
    renderStats();
    renderRooms();
    renderBookings();
    renderGuests();
  }

  function navigate(page) {
    if (page !== "room-editor" && editingRoomId) resetRoomEditor();
    document.querySelectorAll(".page-section").forEach((section) => section.classList.toggle("is-visible", section.id === `page-${page}`));
    const activePage = page === "room-editor" ? "rooms" : page;
    document.querySelectorAll(".nav-link").forEach((button) => button.classList.toggle("is-active", button.dataset.page === activePage));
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
    renderAmenityOptions(byId("roomAmenities"));
    byId("roomModalTitle").textContent = "Добавить номер";
    byId("roomFormSubmit").textContent = "Добавить номер";
    byId("roomModal").hidden = false;
    byId("roomForm").elements.name.focus();
  }

  function openRoomEditor(room) {
    editingRoomId = room.id;
    selectedRoomPhotos = [];
    byId("roomPhotosInput").value = "";
    byId("roomEditorPhotoInput").value = "";
    const form = byId("roomEditorForm");
    form.reset();
    const photos = [...new Set([room.image, ...(Array.isArray(room.photos) ? room.photos : [])]
      .filter(isImageLink))];
    form.elements.name.value = room.name || "";
    form.elements.price.value = room.price ?? "";
    form.elements.area.value = room.area ?? "";
    form.elements.guests.value = room.guests ?? 2;
    form.elements.summary.value = room.summary || "";
    form.elements.description.value = room.description || "";
    editorRoomPhotos = photos;
    renderAmenityOptions(byId("roomEditorAmenities"), Array.isArray(room.amenities) ? room.amenities : []);
    renderRoomEditorPhotos();
    byId("roomEditorTitle").textContent = `Редактировать: ${room.name}`;
    navigate("room-editor");
    form.elements.name.focus();
  }

  function resetRoomEditor() {
    editingRoomId = null;
    editorRoomPhotos = [];
    selectedRoomPhotos = [];
    byId("roomEditorPhotoInput").value = "";
    renderRoomEditorPhotos();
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

  function renderRoomEditorPhotos() {
    editorPhotoObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    editorPhotoObjectUrls = [];
    const previews = [
      ...editorRoomPhotos.map((photo, index) => `
        <div class="room-editor-photo">
          <img src="${escapeHtml(photo)}" alt="Фото номера ${index + 1}">
          ${index === 0 ? '<span class="room-editor-photo__primary">Главное фото</span>' : ""}
          ${index > 0 ? `<button class="room-editor-photo__make-primary" type="button" data-set-main-room-photo="${index}">Сделать главным</button>` : ""}
          <button class="photo-picker__remove" type="button" data-remove-existing-room-photo="${index}" aria-label="Удалить фото ${index + 1}">×</button>
        </div>`),
      ...selectedRoomPhotos.map((file, index) => {
        const url = URL.createObjectURL(file);
        editorPhotoObjectUrls.push(url);
        return `<div class="room-editor-photo">
          <img src="${url}" alt="Новое фото номера ${index + 1}">
          <button class="photo-picker__remove" type="button" data-remove-editor-room-photo="${index}" aria-label="Удалить новое фото ${index + 1}">×</button>
        </div>`;
      }),
    ];
    byId("roomEditorPhotos").innerHTML = previews.length
      ? previews.join("")
      : '<p class="room-editor-photos__empty">Фотографий пока нет.</p>';
    byId("roomEditorAddPhoto").disabled = editorRoomPhotos.length + selectedRoomPhotos.length >= 20;
  }

  async function saveRoomForm(form, roomId, image, photoLinks) {
    const data = new FormData(form);
    const name = String(data.get("name") || "").trim();
    const price = Number(data.get("price"));
    const area = Number(data.get("area"));
    const guests = Number(data.get("guests"));
    const summary = String(data.get("summary") || "").trim();
    const description = String(data.get("description") || "").trim();
    const amenities = getSelectedAmenityValues(form);

    if (!name || !Number.isFinite(price) || price <= 0 || !Number.isFinite(area) || area <= 0 || !Number.isInteger(guests) || guests < 1 || guests > 20) {
      showToast("Проверьте название, цену, площадь и вместимость номера.");
      return;
    }
    if ((image && !isImageLink(image)) || photoLinks.some((photo) => !isImageLink(photo))) {
      showToast("Проверьте ссылки на фотографии номера.");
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
      await api(roomId ? `/api/admin/rooms/${encodeURIComponent(roomId)}` : "/api/admin/rooms", {
        method: roomId ? "PATCH" : "POST",
        body: JSON.stringify({
          name, price, area, guests, image, photos: [...photoLinks, ...uploadedPhotos],
          summary, description, amenities,
        }),
      });
      await Promise.all([refreshRooms(), refreshDashboard()]);
      if (roomId) navigate("rooms");
      else closeModal();
      showToast(roomId ? "Изменения номера сохранены." : "Новый номер добавлен.");
    } catch (error) {
      handleApiError(error);
    }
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
  byId("roomEditorBack").addEventListener("click", () => navigate("rooms"));
  byId("roomEditorCancel").addEventListener("click", () => navigate("rooms"));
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
  byId("roomEditorAddPhoto").addEventListener("click", () => byId("roomEditorPhotoInput").click());
  byId("roomEditorPhotoInput").addEventListener("change", (event) => {
    const files = [...event.currentTarget.files];
    const validTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const validFiles = files.filter((file) => validTypes.has(file.type) && file.size > 0 && file.size <= 4 * 1024 * 1024);
    if (validFiles.length !== files.length) {
      showToast("Выберите JPG, PNG или WebP размером не более 4 МБ.");
    }
    const remaining = Math.max(0, 20 - editorRoomPhotos.length - selectedRoomPhotos.length);
    if (validFiles.length > remaining) {
      showToast("Можно добавить не более 20 фотографий.");
    }
    selectedRoomPhotos = [...selectedRoomPhotos, ...validFiles.slice(0, remaining)];
    renderRoomEditorPhotos();
    event.currentTarget.value = "";
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      closeAmenityMenus();
      if (!byId("roomModal").hidden) closeModal();
    }
    if (event.key === "Enter" && event.target.matches(".amenity-custom-input")) {
      event.preventDefault();
      event.target.closest("[data-custom-amenity-form]").querySelector("[data-save-custom-amenity]").click();
    }
    if (event.key === "Enter" && event.target.matches(".amenity-edit-input")) {
      event.preventDefault();
      event.target.closest("[data-room-amenity-edit]").querySelector("[data-save-room-amenity]").click();
    }
  });
  byId("roomForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const image = String(data.get("image") || "").trim();
    const photoLinks = String(data.get("photos") || "")
      .split(/\r?\n/)
      .map((photo) => photo.trim())
      .filter(Boolean);
    saveRoomForm(event.currentTarget, null, image, photoLinks);
  });
  byId("roomEditorForm").addEventListener("submit", (event) => {
    event.preventDefault();
    if (!editingRoomId) return;
    saveRoomForm(event.currentTarget, editingRoomId, editorRoomPhotos[0] || "", editorRoomPhotos.slice(1));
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
    const amenityButton = event.target.closest("[data-amenity-option]");
    if (amenityButton) {
      const menu = amenityButton.closest(".amenity-option-wrap").querySelector(".amenity-option-menu");
      const willOpen = menu.hidden;
      closeAmenityMenus(menu);
      menu.hidden = !willOpen;
      amenityButton.setAttribute("aria-expanded", String(willOpen));
      return;
    }
    if (!event.target.closest(".amenity-option-menu")) closeAmenityMenus();

    const deleteRoomAmenityButton = event.target.closest("[data-delete-room-amenity]");
    if (deleteRoomAmenityButton) {
      deleteRoomAmenity(deleteRoomAmenityButton);
      return;
    }
    const removeRoomAmenityButton = event.target.closest("[data-remove-room-amenity]");
    if (removeRoomAmenityButton) {
      const picker = removeRoomAmenityButton.closest("[data-amenity-picker]");
      const removedOption = removeRoomAmenityButton.closest(".amenity-option-wrap").querySelector("[data-amenity-option]");
      const selected = getSelectedAmenityValues(picker)
        .filter((amenity) => amenity !== removedOption.dataset.amenity);
      renderAmenityOptions(picker, selected);
      return;
    }
    const addRoomAmenityButton = event.target.closest("[data-add-room-amenity]");
    if (addRoomAmenityButton) {
      const picker = addRoomAmenityButton.closest("[data-amenity-picker]");
      const option = addRoomAmenityButton.closest(".amenity-option-wrap").querySelector("[data-amenity-option]");
      const selected = getSelectedAmenityValues(picker);
      if (!selected.includes(option.dataset.amenity)) {
        if (selected.length >= 20) {
          showToast("Можно выбрать не более 20 удобств.");
          return;
        }
        selected.push(option.dataset.amenity);
      }
      renderAmenityOptions(picker, selected);
      return;
    }
    const editAmenityButton = event.target.closest("[data-edit-room-amenity]");
    if (editAmenityButton) {
      editRoomAmenity(editAmenityButton);
      return;
    }
    const saveAmenityEditButton = event.target.closest("[data-save-room-amenity]");
    if (saveAmenityEditButton) {
      saveRoomAmenityEdit(saveAmenityEditButton);
      return;
    }
    const cancelAmenityEditButton = event.target.closest("[data-cancel-room-amenity]");
    if (cancelAmenityEditButton) {
      const option = cancelAmenityEditButton.closest(".amenity-option-wrap");
      const picker = cancelAmenityEditButton.closest("[data-amenity-picker]");
      const selected = getSelectedAmenityValues(picker);
      selected.push(option.dataset.originalAmenity);
      renderAmenityOptions(picker, selected);
      return;
    }
    const addAmenityButton = event.target.closest("[data-add-custom-amenity]");
    if (addAmenityButton) {
      const picker = addAmenityButton.closest("[data-amenity-picker]");
      if (!picker.querySelector("[data-custom-amenity-form]")) {
        addAmenityButton.insertAdjacentHTML("beforebegin", `
          <div class="amenity-custom-form" data-custom-amenity-form>
            <input class="amenity-custom-input" type="text" maxlength="60" placeholder="Своё удобство" aria-label="Название своего удобства">
            <button class="amenity-custom-submit" type="button" data-save-custom-amenity>Добавить</button>
            <button class="amenity-custom-cancel" type="button" data-cancel-custom-amenity aria-label="Отмена">×</button>
          </div>`);
      }
      picker.querySelector(".amenity-custom-input").focus();
      return;
    }
    const saveAmenityButton = event.target.closest("[data-save-custom-amenity]");
    if (saveAmenityButton) {
      addCustomAmenity(saveAmenityButton.closest("[data-amenity-picker]"));
      return;
    }
    const cancelAmenityButton = event.target.closest("[data-cancel-custom-amenity]");
    if (cancelAmenityButton) {
      cancelAmenityButton.closest("[data-custom-amenity-form]").remove();
      return;
    }
    const makePrimaryPhoto = event.target.closest("[data-set-main-room-photo]");
    if (makePrimaryPhoto) {
      const [photo] = editorRoomPhotos.splice(Number(makePrimaryPhoto.dataset.setMainRoomPhoto), 1);
      if (photo) editorRoomPhotos.unshift(photo);
      renderRoomEditorPhotos();
      return;
    }
    const removeExistingPhoto = event.target.closest("[data-remove-existing-room-photo]");
    if (removeExistingPhoto) {
      editorRoomPhotos.splice(Number(removeExistingPhoto.dataset.removeExistingRoomPhoto), 1);
      renderRoomEditorPhotos();
      return;
    }
    const removeEditorPhoto = event.target.closest("[data-remove-editor-room-photo]");
    if (removeEditorPhoto) {
      selectedRoomPhotos.splice(Number(removeEditorPhoto.dataset.removeEditorRoomPhoto), 1);
      renderRoomEditorPhotos();
      return;
    }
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
