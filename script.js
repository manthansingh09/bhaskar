(() => {
  const nav = document.querySelector("[data-nav]");
  const toggle = document.querySelector(".nav-toggle");
  const links = document.querySelectorAll(".nav-links a");
  const sections = [...document.querySelectorAll("main section[id]")];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const onScroll = () => {
    if (!nav) return;
    nav.classList.toggle("is-scrolled", window.scrollY > 8);
  };
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });

  const setMenu = (open) => {
    if (!nav || !toggle) return;
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  };

  toggle?.addEventListener("click", () => {
    setMenu(!nav.classList.contains("is-open"));
  });

  links.forEach((link) => {
    link.addEventListener("click", () => setMenu(false));
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setMenu(false);
  });

  const setActive = () => {
    const y = window.scrollY + (nav?.offsetHeight || 72) + 40;
    let current = sections[0]?.id;
    for (const section of sections) {
      if (section.offsetTop <= y) current = section.id;
    }
    links.forEach((link) => {
      const match = link.getAttribute("href") === `#${current}`;
      link.classList.toggle("is-active", match);
    });
  };
  setActive();
  window.addEventListener("scroll", setActive, { passive: true });

  if (!reduceMotion && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -6% 0px" }
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("is-visible"));
  }

  // Hero rings: quiet orbits around the brand mark, with light moving along them.
  const rings = document.querySelector("[data-rings]");
  if (rings) {
    const addRing = (rx, ry, className) => {
      const ring = document.createElementNS("http://www.w3.org/2000/svg", "ellipse");
      ring.setAttribute("rx", rx);
      ring.setAttribute("ry", ry);
      ring.setAttribute("class", className);
      rings.append(ring);
      return ring;
    };
    for (let n = 0; n < 9; n++) {
      const rx = 215 + n * (52 + n * 6);
      const ry = 128 + n * (24 + n * 3);
      addRing(rx, ry, "ring");
      const pulse = addRing(rx, ry, n % 3 === 1 ? "pulse is-green" : "pulse");
      pulse.setAttribute("pathLength", "2000");
      pulse.style.setProperty("--t", `${18 + n * 3}s`);
      pulse.style.setProperty("--d", `${-n * 7.3}s`);
    }
  }

  const copyButton = document.querySelector("[data-copy]");
  const copyStatus = document.querySelector(".copy-status");
  if (copyButton && navigator.clipboard) {
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(copyButton.dataset.copy);
        copyStatus.textContent = "Copied";
      } catch {
        copyStatus.textContent = "Couldn’t copy. Please select the address above.";
      }
    });
  }
})();
