(() => {
        const input = document.querySelector("#roomPhotos");
        const list = document.querySelector("#roomPhotoList");
        const photosInput = document.querySelector("#roomPhotosData");
        const imageInput = document.querySelector("#roomImage");
        let photos = [];

        function renderPhotos() {
          photosInput.value = JSON.stringify(photos);
          imageInput.value = photos[0] || "";
          list.innerHTML = "";
          photos.forEach((photo, index) => {
            const item = document.createElement("span");
            item.className = "room-photo-item";
            item.innerHTML = '<img alt="Фотография номера"><button class="room-photo-remove" type="button" aria-label="Удалить фотографию">×</button>';
            item.querySelector("img").src = photo;
            item.querySelector("button").addEventListener("click", () => {
              photos.splice(index, 1);
              renderPhotos();
            });
            list.appendChild(item);
          });
        }

        input.addEventListener("change", async () => {
          const files = [...input.files];
          for (const file of files) {
            if (photos.length >= 20) {
              alert("Можно добавить не больше 20 фотографий.");
              break;
            }
            if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
              alert(`Файл «${file.name}» имеет неподдерживаемый формат.`);
              continue;
            }
            if (file.size > 4 * 1024 * 1024) {
              alert(`Файл «${file.name}» больше 4 МБ.`);
              continue;
            }
            const dataUrl = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result);
              reader.onerror = () => reject(new Error("Не удалось прочитать файл."));
              reader.readAsDataURL(file);
            });
            photos.push(dataUrl);
          }
          input.value = "";
          renderPhotos();
        });
      })();
