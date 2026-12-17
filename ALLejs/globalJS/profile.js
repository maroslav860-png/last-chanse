const avatarFile = document.querySelector("#avatarFile");
      document.querySelector("#avatarAdd").addEventListener("click", () => avatarFile.click());
      avatarFile.addEventListener("change", (event) => {
        const file = event.target.files[0];
        if (!file) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
          event.target.value = "";
          alert("Выберите изображение в формате PNG, JPEG или WebP.");
          return;
        }
        if (file.size > 1024 * 1024) {
          event.target.value = "";
          alert("Выберите изображение размером не более 1 МБ.");
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          document.querySelector("#avatarData").value = reader.result;
          const preview = document.querySelector("#avatarPreview");
          preview.src = reader.result;
          preview.style.display = "block";
          document.querySelector("#avatarPlaceholder")?.remove();
        };
        reader.readAsDataURL(file);
      });

      const birthDateValue = document.querySelector("#birthDateValue");
      const birthDateDisplay = document.querySelector("#birthDateDisplay");
      const birthDateCalendar = document.querySelector("#birthDateCalendar");
      const birthDateMonth = document.querySelector("#birthDateMonth");
      const birthDateYear = document.querySelector("#birthDateYear");
      const birthDateDays = document.querySelector("#birthDateDays");
      const birthDateToggle = document.querySelector("#birthDateToggle");
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
      let shownMonth = today.getMonth();
      let shownYear = today.getFullYear();

      monthNames.forEach((name, month) => {
        const option = document.createElement("option");
        option.value = month;
        option.textContent = name;
        birthDateMonth.append(option);
      });
      for (let year = today.getFullYear(); year >= 1900; year -= 1) {
        const option = document.createElement("option");
        option.value = year;
        option.textContent = year;
        birthDateYear.append(option);
      }

      function toIsoDate(year, month, day) {
        return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }

      function formatDate(year, month, day) {
        return `${String(day).padStart(2, "0")}.${String(month + 1).padStart(2, "0")}.${year}`;
      }

      function renderBirthDateCalendar() {
        birthDateMonth.value = shownMonth;
        birthDateYear.value = shownYear;
        birthDateDays.replaceChildren();
        const firstWeekday = (new Date(shownYear, shownMonth, 1).getDay() + 6) % 7;
        const daysInMonth = new Date(shownYear, shownMonth + 1, 0).getDate();
        const lastSelectableDay = shownYear === today.getFullYear() && shownMonth === today.getMonth()
          ? today.getDate()
          : shownYear < today.getFullYear() || (shownYear === today.getFullYear() && shownMonth < today.getMonth())
            ? daysInMonth
            : 0;
        for (let blank = 0; blank < firstWeekday; blank += 1) {
          birthDateDays.append(document.createElement("span"));
        }
        for (let day = 1; day <= daysInMonth; day += 1) {
          const button = document.createElement("button");
          const isoDate = toIsoDate(shownYear, shownMonth, day);
          button.className = "birth-date__day";
          button.type = "button";
          button.textContent = day;
          button.setAttribute("aria-label", formatDate(shownYear, shownMonth, day));
          button.disabled = day > lastSelectableDay;
          if (isoDate === birthDateValue.value) {
            button.classList.add("birth-date__day--selected");
            button.setAttribute("aria-pressed", "true");
          }
          button.addEventListener("click", () => {
            birthDateValue.value = isoDate;
            birthDateDisplay.value = formatDate(shownYear, shownMonth, day);
            closeBirthDateCalendar();
          });
          birthDateDays.append(button);
        }
        document.querySelector("#birthDatePrev").disabled = shownYear === 1900 && shownMonth === 0;
        document.querySelector("#birthDateNext").disabled = shownYear === today.getFullYear() && shownMonth === today.getMonth();
      }

      function openBirthDateCalendar() {
        birthDateCalendar.hidden = false;
        birthDateDisplay.setAttribute("aria-expanded", "true");
        birthDateToggle.setAttribute("aria-expanded", "true");
        renderBirthDateCalendar();
      }

      function closeBirthDateCalendar() {
        birthDateCalendar.hidden = true;
        birthDateDisplay.setAttribute("aria-expanded", "false");
        birthDateToggle.setAttribute("aria-expanded", "false");
      }

      if (/^\d{4}-\d{2}-\d{2}$/.test(birthDateValue.value)) {
        const [year, month, day] = birthDateValue.value.split("-").map(Number);
        const parsedDate = new Date(year, month - 1, day);
        if (parsedDate.getFullYear() === year && parsedDate.getMonth() === month - 1 && parsedDate.getDate() === day) {
          birthDateDisplay.value = formatDate(year, month - 1, day);
          shownMonth = month - 1;
          shownYear = year;
        }
      }

      birthDateDisplay.addEventListener("click", openBirthDateCalendar);
      birthDateToggle.addEventListener("click", () => {
        if (birthDateCalendar.hidden) openBirthDateCalendar();
        else closeBirthDateCalendar();
      });
      document.querySelector("#birthDatePrev").addEventListener("click", () => {
        if (shownYear === 1900 && shownMonth === 0) return;
        shownMonth -= 1;
        if (shownMonth < 0) { shownMonth = 11; shownYear -= 1; }
        renderBirthDateCalendar();
      });
      document.querySelector("#birthDateNext").addEventListener("click", () => {
        if (shownYear === today.getFullYear() && shownMonth === today.getMonth()) return;
        shownMonth += 1;
        if (shownMonth > 11) { shownMonth = 0; shownYear += 1; }
        renderBirthDateCalendar();
      });
      birthDateMonth.addEventListener("change", () => { shownMonth = Number(birthDateMonth.value); renderBirthDateCalendar(); });
      birthDateYear.addEventListener("change", () => {
        shownYear = Number(birthDateYear.value);
        if (shownYear === today.getFullYear() && shownMonth > today.getMonth()) shownMonth = today.getMonth();
        renderBirthDateCalendar();
      });
      document.addEventListener("click", (event) => {
        if (!document.querySelector("#birthDatePicker").contains(event.target)) closeBirthDateCalendar();
      });
