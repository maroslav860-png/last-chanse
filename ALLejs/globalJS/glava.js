const header = document.querySelector(".site-header");
      const sections = [...document.querySelectorAll("main > section[id]")];
      const navigationButtons = document.querySelectorAll(".section-navigation__button");
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

      function updateHeaderHeight() {
        document.documentElement.style.setProperty("--site-header-height", `${header.offsetHeight}px`);
      }

      function getCurrentSectionIndex() {
        const headerHeight = header.offsetHeight;
        return sections.reduce((nearestIndex, section, index) => {
          const nearestDistance = Math.abs(sections[nearestIndex].getBoundingClientRect().top - headerHeight);
          const distance = Math.abs(section.getBoundingClientRect().top - headerHeight);
          return distance < nearestDistance ? index : nearestIndex;
        }, 0);
      }

      function updateSectionNavigation() {
        const currentIndex = getCurrentSectionIndex();
        navigationButtons.forEach((button) => {
          const direction = button.dataset.direction === "up" ? -1 : 1;
          button.disabled = !sections[currentIndex + direction];
        });
      }

      function updateLayout() {
        updateHeaderHeight();
        updateSectionNavigation();
      }

      navigationButtons.forEach((button) => {
        button.addEventListener("click", () => {
          const currentIndex = getCurrentSectionIndex();
          const direction = button.dataset.direction === "up" ? -1 : 1;
          const destination = sections[currentIndex + direction];

          if (destination) {
            destination.scrollIntoView({
              behavior: reducedMotion.matches ? "auto" : "smooth",
              block: "start",
            });
          }
        });
      });

      window.addEventListener("scroll", updateSectionNavigation, { passive: true });
      window.addEventListener("resize", updateLayout);
      updateLayout();
