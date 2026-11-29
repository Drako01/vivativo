// Progressive enhancement only: the site works without JavaScript.
// No cookies, storage, analytics or network requests.
(() => {
  const button = document.querySelector(".menu-button");
  const menu = document.getElementById("menu");
  if (button && menu) {
    const set = (open) => button.setAttribute("aria-expanded", String(open));
    button.hidden = false;
    set(false);
    button.addEventListener("click", () =>
      set(button.getAttribute("aria-expanded") !== "true"),
    );
    menu.addEventListener("click", (event) => {
      if (event.target.closest("a")) set(false);
    });
    document.addEventListener("keydown", (event) => {
      if (
        event.key === "Escape" &&
        button.getAttribute("aria-expanded") === "true"
      ) {
        set(false);
        button.focus();
      }
    });
  }
  for (const node of document.querySelectorAll("[data-year]"))
    node.textContent = String(new Date().getFullYear());
})();
