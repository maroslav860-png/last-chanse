(() => {
        document.querySelectorAll("[data-edit-review]").forEach((button) => {
          button.addEventListener("click", () => {
            const reviewId = button.dataset.editReview;
            const form = document.querySelector(`[data-edit-form="${reviewId}"]`);
            if (!form) return;
            form.classList.add("is-open");
            button.hidden = true;
            form.querySelector("textarea")?.focus();
          });
        });
        document.querySelectorAll("[data-cancel-review]").forEach((button) => {
          button.addEventListener("click", () => {
            const reviewId = button.dataset.cancelReview;
            document.querySelector(`[data-edit-form="${reviewId}"]`)?.classList.remove("is-open");
            const editButton = document.querySelector(`[data-edit-review="${reviewId}"]`);
            if (editButton) editButton.hidden = false;
          });
        });
      })();

(() => {
        const gallery = document.querySelector("[data-gallery-photos]");
        const photos = JSON.parse(gallery.dataset.galleryPhotos);
        if (!photos.length) return;

        const modal = document.querySelector("[data-gallery-modal]");
        const image = document.querySelector("[data-gallery-image]");
        const counter = document.querySelector("[data-gallery-counter]");
        let currentIndex = 0;

        function renderGallery() {
          image.src = photos[currentIndex];
          counter.textContent = `${currentIndex + 1} / ${photos.length}`;
          document.querySelector("[data-gallery-prev]").disabled = photos.length < 2;
          document.querySelector("[data-gallery-next]").disabled = photos.length < 2;
        }

        function openGallery(index) {
          currentIndex = Math.max(0, Math.min(Number(index) || 0, photos.length - 1));
          renderGallery();
          modal.classList.add("is-open");
          modal.setAttribute("aria-hidden", "false");
          document.body.style.overflow = "hidden";
        }

        function closeGallery() {
          modal.classList.remove("is-open");
          modal.setAttribute("aria-hidden", "true");
          document.body.style.overflow = "";
        }

        document.querySelectorAll("[data-gallery-index], [data-open-gallery]").forEach((item) => {
          item.addEventListener("click", () => openGallery(item.dataset.galleryIndex ?? item.dataset.openGallery));
        });
        document.querySelector("[data-gallery-close]").addEventListener("click", closeGallery);
        document.querySelector("[data-gallery-prev]").addEventListener("click", () => {
          currentIndex = (currentIndex - 1 + photos.length) % photos.length;
          renderGallery();
        });
        document.querySelector("[data-gallery-next]").addEventListener("click", () => {
          currentIndex = (currentIndex + 1) % photos.length;
          renderGallery();
        });
        modal.addEventListener("click", (event) => {
          if (event.target === modal) closeGallery();
        });
        document.addEventListener("keydown", (event) => {
          if (!modal.classList.contains("is-open")) return;
          if (event.key === "Escape") closeGallery();
          if (event.key === "ArrowLeft") document.querySelector("[data-gallery-prev]").click();
          if (event.key === "ArrowRight") document.querySelector("[data-gallery-next]").click();
        });
      })();
