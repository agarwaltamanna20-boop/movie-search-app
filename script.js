/* =============================================================
   CineSearch — script.js
   Vanilla JS powered by the free OMDB API
   ============================================================= */

"use strict";

// ─── 1. State ─────────────────────────────────────────────────────────────────
const state = {
  currentQuery: "",
  currentType: "",
  currentYear: "",
  currentPage: 1,
  totalResults: 0,
  resultsPerPage: 10,
  currentSort: "default",
  viewMode: "grid", // "grid" | "list"
  favorites: [],
  allCurrentResults: [],
  searchDebounceTimer: null,
  suggestionDebounceTimer: null,
};

// ─── 2. DOM References ────────────────────────────────────────────────────────
const dom = {
  mainSearchForm: document.getElementById("mainSearchForm"),
  mainSearchInput: document.getElementById("mainSearchInput"),
  navbarSearchForm: document.getElementById("navbarSearchForm"),
  navbarSearchInput: document.getElementById("navbarSearchInput"),
  typeFilter: document.getElementById("typeFilter"),
  yearFilter: document.getElementById("yearFilter"),
  sortSelect: document.getElementById("sortSelect"),
  resultsGrid: document.getElementById("resultsGrid"),
  loadingContainer: document.getElementById("loadingContainer"),
  alertContainer: document.getElementById("alertContainer"),
  alertMessage: document.getElementById("alertMessage"),
  emptyState: document.getElementById("emptyState"),
  welcomeState: document.getElementById("welcomeState"),
  sectionHeader: document.getElementById("sectionHeader"),
  resultsTitle: document.getElementById("resultsTitle"),
  resultsSubtitle: document.getElementById("resultsSubtitle"),
  paginationContainer: document.getElementById("paginationContainer"),
  pagination: document.getElementById("pagination"),
  gridViewBtn: document.getElementById("gridViewBtn"),
  listViewBtn: document.getElementById("listViewBtn"),
  favoritesGrid: document.getElementById("favoritesGrid"),
  favoritesEmptyState: document.getElementById("favoritesEmptyState"),
  clearFavoritesBtn: document.getElementById("clearFavoritesBtn"),
  movieDetailModal: document.getElementById("movieDetailModal"),
  movieDetailBody: document.getElementById("movieDetailBody"),
  searchSuggestions: document.getElementById("searchSuggestions"),
  copyrightYear: document.getElementById("copyrightYear"),
  toastNotification: document.getElementById("toastNotification"),
  toastBody: document.getElementById("toastBody"),
  mainNavbar: document.getElementById("mainNavbar"),
};

// ─── 3. Bootstrap Modal Instance ──────────────────────────────────────────────
const movieModal = new bootstrap.Modal(dom.movieDetailModal, {
  keyboard: true,
  backdrop: true,
});

// ─── 4. Toast Utility ─────────────────────────────────────────────────────────
function showToast(message, type = "info") {
  const iconMap = {
    success: "✅",
    error: "❌",
    info: "ℹ️",
    warning: "⚠️",
  };

  dom.toastBody.textContent = `${iconMap[type] || ""} ${message}`;
  dom.toastNotification.className = `toast custom-toast align-items-center show`;
  const toastInstance = bootstrap.Toast.getOrCreateInstance(dom.toastNotification, {
    delay: 3000,
  });
  toastInstance.show();
}

// ─── 5. API Call ──────────────────────────────────────────────────────────────
async function fetchFromOMDB(params) {
  // Safety check: ensure the API key has been set
  if (!CONFIG.OMDB_API_KEY || CONFIG.OMDB_API_KEY === "YOUR_API_KEY_HERE") {
    throw new Error(
      "⚙️  Please set your OMDB API key in config.js before searching. Get a free key at omdbapi.com/apikey.aspx"
    );
  }

  const url = new URL(CONFIG.OMDB_BASE_URL);
  url.searchParams.set("apikey", CONFIG.OMDB_API_KEY);
  for (const [key, val] of Object.entries(params)) {
    if (val) url.searchParams.set(key, val);
  }

  const response = await fetch(url.toString());
  if (!response.ok) {
    throw new Error(`Network error: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  if (data.Response === "False") {
    throw new Error(data.Error || "No results found.");
  }
  return data;
}

// ─── 6. Search ────────────────────────────────────────────────────────────────
async function performSearch(query, page = 1, pushState = true) {
  if (!query || query.trim().length < 1) return;

  state.currentQuery = query.trim();
  state.currentPage = page;

  showLoading(true);
  hideAllStates();
  hideSuggestions();

  // Scroll to results
  document.getElementById("searchSection").scrollIntoView({ behavior: "smooth", block: "start" });

  try {
    const params = {
      s: state.currentQuery,
      page: state.currentPage,
    };
    if (state.currentType) params.type = state.currentType;
    if (state.currentYear) params.y = state.currentYear;

    const data = await fetchFromOMDB(params);

    state.totalResults = parseInt(data.totalResults, 10) || 0;
    state.allCurrentResults = data.Search || [];

    // Apply client-side sort
    const sorted = sortResults([...state.allCurrentResults]);
    renderCards(sorted);
    renderSectionHeader();
    renderPagination();
  } catch (err) {
    showError(err.message);
  } finally {
    showLoading(false);
  }
}

// ─── 7. Sort Utility ──────────────────────────────────────────────────────────
function sortResults(results) {
  switch (state.currentSort) {
    case "year-desc":
      return results.sort((a, b) => parseInt(b.Year) - parseInt(a.Year));
    case "year-asc":
      return results.sort((a, b) => parseInt(a.Year) - parseInt(b.Year));
    case "title-asc":
      return results.sort((a, b) => a.Title.localeCompare(b.Title));
    case "title-desc":
      return results.sort((a, b) => b.Title.localeCompare(a.Title));
    default:
      return results;
  }
}

// ─── 8. Render Cards ──────────────────────────────────────────────────────────
function renderCards(movies) {
  dom.resultsGrid.innerHTML = "";
  if (!movies || movies.length === 0) {
    showEmptyState();
    return;
  }

  // Apply list/grid class
  dom.resultsGrid.className = state.viewMode === "list"
    ? "row g-3 list-view"
    : "row g-4";

  movies.forEach((movie, index) => {
    const col = document.createElement("div");
    col.className = state.viewMode === "list"
      ? "col-12 movie-card-col"
      : "col-6 col-md-4 col-lg-3 col-xl-2-4 movie-card-col";

    col.style.animationDelay = `${index * 0.06}s`;

    const hasPoster = movie.Poster && movie.Poster !== "N/A";
    const isFav = state.favorites.some((f) => f.imdbID === movie.imdbID);

    col.innerHTML = `
      <div class="movie-card" data-imdbid="${movie.imdbID}" role="article" aria-label="${movie.Title}">
        <div class="movie-poster-wrapper">
          ${
            hasPoster
              ? `<img src="${movie.Poster}" alt="${movie.Title} poster" class="movie-poster" loading="lazy" />`
              : `<div class="movie-poster-placeholder"><span>🎬</span><span>No Poster</span></div>`
          }
          <span class="movie-type-badge">${movie.Type || "Movie"}</span>
          <span class="movie-year-badge">${movie.Year || "—"}</span>
          <div class="movie-card-overlay">
            <div class="overlay-actions">
              <button class="overlay-btn details-btn" data-imdbid="${movie.imdbID}" aria-label="View details for ${movie.Title}">
                <i class="bi bi-info-circle"></i> Details
              </button>
              <button class="overlay-btn favorite-btn ${isFav ? "favorite-active" : ""}" data-imdbid="${movie.imdbID}" data-title="${movie.Title}" aria-label="${isFav ? "Remove from" : "Add to"} favorites">
                <i class="bi bi-heart${isFav ? "-fill" : ""}"></i>
                ${isFav ? "Saved" : "Save"}
              </button>
            </div>
          </div>
        </div>
        <div class="movie-card-body">
          <div class="movie-title">${movie.Title}</div>
          <div class="movie-meta">
            <span>${movie.Year || "N/A"}</span>
            <span class="movie-meta-dot">•</span>
            <span>${capitalizeFirst(movie.Type) || "Movie"}</span>
          </div>
        </div>
      </div>
    `;

    // Card-level click → open details (but not on overlay buttons)
    col.querySelector(".movie-card").addEventListener("click", function (e) {
      if (!e.target.closest(".overlay-btn")) {
        openMovieDetails(movie.imdbID);
      }
    });

    // Details button
    col.querySelector(".details-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      openMovieDetails(movie.imdbID);
    });

    // Favorite button
    col.querySelector(".favorite-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      toggleFavorite(movie);
      renderCards(sortResults([...state.allCurrentResults]));
      renderFavorites();
    });

    dom.resultsGrid.appendChild(col);
  });
}

// ─── 9. Section Header ────────────────────────────────────────────────────────
function renderSectionHeader() {
  dom.sectionHeader.style.display = "flex";
  dom.resultsTitle.textContent = `Results for "${state.currentQuery}"`;
  const totalPages = Math.ceil(state.totalResults / state.resultsPerPage);
  dom.resultsSubtitle.textContent = `${state.totalResults.toLocaleString()} results found · Page ${state.currentPage} of ${totalPages}`;
}

// ─── 10. Pagination ───────────────────────────────────────────────────────────
function renderPagination() {
  const totalPages = Math.ceil(state.totalResults / state.resultsPerPage);
  if (totalPages <= 1) {
    dom.paginationContainer.style.display = "none";
    return;
  }

  dom.paginationContainer.style.display = "block";
  dom.pagination.innerHTML = "";

  const range = getPaginationRange(state.currentPage, totalPages);

  // Prev
  const prevLi = createPageItem("← Prev", state.currentPage - 1, state.currentPage === 1);
  dom.pagination.appendChild(prevLi);

  range.forEach((item) => {
    if (item === "...") {
      const ellipsis = document.createElement("li");
      ellipsis.className = "page-item disabled";
      ellipsis.innerHTML = `<span class="page-link" style="background:transparent;border:none;color:var(--text-muted)">…</span>`;
      dom.pagination.appendChild(ellipsis);
    } else {
      const li = createPageItem(item, item, false, item === state.currentPage);
      dom.pagination.appendChild(li);
    }
  });

  // Next
  const nextLi = createPageItem("Next →", state.currentPage + 1, state.currentPage === totalPages);
  dom.pagination.appendChild(nextLi);
}

function createPageItem(label, page, disabled = false, active = false) {
  const li = document.createElement("li");
  li.className = `page-item${disabled ? " disabled" : ""}${active ? " active" : ""}`;
  const btn = document.createElement("button");
  btn.className = "page-link";
  btn.textContent = label;
  btn.setAttribute("aria-label", `Go to page ${page}`);
  if (!disabled && !active) {
    btn.addEventListener("click", () => {
      performSearch(state.currentQuery, page);
    });
  }
  li.appendChild(btn);
  return li;
}

function getPaginationRange(current, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (current <= 4) return [1, 2, 3, 4, 5, "...", total];
  if (current >= total - 3) return [1, "...", total - 4, total - 3, total - 2, total - 1, total];
  return [1, "...", current - 1, current, current + 1, "...", total];
}

// ─── 11. Movie Detail Modal ───────────────────────────────────────────────────
async function openMovieDetails(imdbID) {
  dom.movieDetailBody.innerHTML = `
    <div class="text-center py-5">
      <div class="loading-spinner">
        <div class="spinner-ring"></div>
        <div class="spinner-ring"></div>
        <div class="spinner-ring"></div>
      </div>
      <p class="loading-text mt-3">Loading details...</p>
    </div>
  `;
  movieModal.show();

  try {
    const data = await fetchFromOMDB({ i: imdbID, plot: "full" });

    const hasPoster = data.Poster && data.Poster !== "N/A";
    const isFav = state.favorites.some((f) => f.imdbID === data.imdbID);
    const ratings = data.Ratings || [];

    dom.movieDetailBody.innerHTML = `
      <div class="detail-hero" style="${hasPoster ? `background-image: url('${data.Poster}')` : "background: var(--bg-secondary)"}">
        <div class="detail-hero-overlay"></div>
        <div class="detail-content">
          ${hasPoster ? `<img src="${data.Poster}" alt="${data.Title} poster" class="detail-poster" />` : ""}
          <div class="detail-info">
            <h2 class="detail-title">${data.Title}</h2>
            <div class="mb-2">
              ${data.Year ? `<span class="detail-badge"><i class="bi bi-calendar3"></i> ${data.Year}</span>` : ""}
              ${data.Rated ? `<span class="detail-badge">${data.Rated}</span>` : ""}
              ${data.Runtime ? `<span class="detail-badge"><i class="bi bi-clock"></i> ${data.Runtime}</span>` : ""}
              ${data.Genre ? data.Genre.split(",").slice(0, 3).map(g => `<span class="detail-badge">${g.trim()}</span>`).join("") : ""}
            </div>
            <div class="detail-rating-row">
              ${data.imdbRating && data.imdbRating !== "N/A"
                ? `<div class="detail-rating"><i class="bi bi-star-fill"></i> ${data.imdbRating}<small class="detail-rating-source ms-1">/ 10 IMDB</small></div>`
                : ""}
              ${ratings.filter(r => r.Source !== "Internet Movie Database").slice(0, 2).map(r =>
                `<div style="font-size:0.8rem; color: var(--text-secondary);">${r.Source}: <strong>${r.Value}</strong></div>`
              ).join("")}
            </div>
            <p class="detail-plot">${data.Plot || "No synopsis available."}</p>
            <div class="d-flex gap-2 mt-2">
              <button class="btn search-btn" style="font-size:0.82rem; padding:0.45rem 1rem;"
                onclick="window.open('https://www.imdb.com/title/${data.imdbID}/', '_blank')">
                <i class="bi bi-box-arrow-up-right me-1"></i>View on IMDB
              </button>
              <button class="btn ${isFav ? "clear-favorites-btn" : "search-btn"}" style="font-size:0.82rem; padding:0.45rem 1rem; background:${isFav ? "rgba(233,69,96,0.15)" : ""};"
                id="modalFavBtn" onclick="toggleFavoriteById('${data.imdbID}', '${data.Title.replace(/'/g, "\\'")}', '${data.Poster}', '${data.Year}', '${data.Type}')">
                <i class="bi bi-heart${isFav ? "-fill" : ""} me-1"></i>${isFav ? "Remove Favorite" : "Add to Favorites"}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="detail-meta-grid">
        ${buildMetaItem("Director", data.Director)}
        ${buildMetaItem("Writer", data.Writer)}
        ${buildMetaItem("Actors", data.Actors)}
        ${buildMetaItem("Language", data.Language)}
        ${buildMetaItem("Country", data.Country)}
        ${buildMetaItem("Awards", data.Awards)}
        ${buildMetaItem("Box Office", data.BoxOffice)}
        ${buildMetaItem("Released", data.Released)}
      </div>
    `;
  } catch (err) {
    dom.movieDetailBody.innerHTML = `
      <div class="text-center py-5 px-3">
        <div style="font-size:3rem">😕</div>
        <h5 class="mt-3" style="color:var(--text-primary)">Failed to load details</h5>
        <p style="color:var(--text-muted); font-size:0.88rem">${err.message}</p>
      </div>
    `;
  }
}

function buildMetaItem(label, value) {
  if (!value || value === "N/A") return "";
  return `
    <div class="detail-meta-item">
      <div class="detail-meta-label">${label}</div>
      <div class="detail-meta-value">${value}</div>
    </div>
  `;
}

// ─── 12. Favorites ────────────────────────────────────────────────────────────
function loadFavorites() {
  try {
    const saved = localStorage.getItem("cinesearch_favorites");
    state.favorites = saved ? JSON.parse(saved) : [];
  } catch {
    state.favorites = [];
  }
}

function saveFavorites() {
  localStorage.setItem("cinesearch_favorites", JSON.stringify(state.favorites));
}

function toggleFavorite(movie) {
  const idx = state.favorites.findIndex((f) => f.imdbID === movie.imdbID);
  if (idx === -1) {
    state.favorites.push(movie);
    showToast(`"${movie.Title}" added to favorites!`, "success");
  } else {
    state.favorites.splice(idx, 1);
    showToast(`"${movie.Title}" removed from favorites.`, "info");
  }
  saveFavorites();
}

// Called from inline modal button (no reference to movie obj directly)
window.toggleFavoriteById = function (imdbID, title, poster, year, type) {
  const movie = { imdbID, Title: title, Poster: poster, Year: year, Type: type };
  toggleFavorite(movie);
  renderFavorites();

  // Update modal button
  const btn = document.getElementById("modalFavBtn");
  if (btn) {
    const isFav = state.favorites.some((f) => f.imdbID === imdbID);
    btn.innerHTML = `<i class="bi bi-heart${isFav ? "-fill" : ""} me-1"></i>${isFav ? "Remove Favorite" : "Add to Favorites"}`;
  }
};

function renderFavorites() {
  dom.favoritesGrid.innerHTML = "";

  if (state.favorites.length === 0) {
    dom.favoritesEmptyState.style.display = "block";
    dom.clearFavoritesBtn.style.display = "none";
    dom.favoritesGrid.appendChild(dom.favoritesEmptyState);
    return;
  }

  dom.favoritesEmptyState.style.display = "none";
  dom.clearFavoritesBtn.style.display = "inline-flex";

  state.favorites.forEach((movie) => {
    const col = document.createElement("div");
    col.className = "col-6 col-md-4 col-lg-3 col-xl-2-4 movie-card-col";

    const hasPoster = movie.Poster && movie.Poster !== "N/A";
    col.innerHTML = `
      <div class="movie-card">
        <div class="movie-poster-wrapper">
          ${hasPoster
            ? `<img src="${movie.Poster}" alt="${movie.Title}" class="movie-poster" loading="lazy" />`
            : `<div class="movie-poster-placeholder"><span>🎬</span><span>No Poster</span></div>`}
          <span class="movie-type-badge">${movie.Type || "Movie"}</span>
          <span class="movie-year-badge">${movie.Year || "—"}</span>
          <div class="movie-card-overlay">
            <div class="overlay-actions">
              <button class="overlay-btn" onclick="openMovieDetails('${movie.imdbID}')">
                <i class="bi bi-info-circle"></i> Details
              </button>
              <button class="overlay-btn favorite-active remove-fav-btn" data-imdbid="${movie.imdbID}">
                <i class="bi bi-heart-fill"></i> Remove
              </button>
            </div>
          </div>
        </div>
        <div class="movie-card-body">
          <div class="movie-title">${movie.Title}</div>
          <div class="movie-meta">
            <span>${movie.Year || "N/A"}</span>
            <span class="movie-meta-dot">•</span>
            <span>${capitalizeFirst(movie.Type) || "Movie"}</span>
          </div>
        </div>
      </div>
    `;

    col.querySelector(".remove-fav-btn").addEventListener("click", () => {
      toggleFavorite(movie);
      renderFavorites();
      if (state.allCurrentResults.length > 0) {
        renderCards(sortResults([...state.allCurrentResults]));
      }
    });

    col.querySelector(".movie-card").addEventListener("click", function (e) {
      if (!e.target.closest(".overlay-btn")) {
        openMovieDetails(movie.imdbID);
      }
    });

    dom.favoritesGrid.appendChild(col);
  });
}

// Make accessible globally for modal onclick
window.openMovieDetails = openMovieDetails;

// ─── 13. Search Suggestions ──────────────────────────────────────────────────
function showSuggestions(results) {
  dom.searchSuggestions.innerHTML = "";
  if (!results || results.length === 0) {
    hideSuggestions();
    return;
  }

  results.slice(0, 6).forEach((movie) => {
    const item = document.createElement("div");
    item.className = "suggestion-item";
    item.setAttribute("role", "option");
    item.innerHTML = `
      ${movie.Poster && movie.Poster !== "N/A"
        ? `<img src="${movie.Poster}" class="suggestion-poster" alt="${movie.Title}" />`
        : `<div class="suggestion-poster d-flex align-items-center justify-content-center" style="font-size:1.2rem">🎬</div>`}
      <div>
        <div class="suggestion-title">${movie.Title}</div>
        <div class="suggestion-year">${movie.Year} · ${capitalizeFirst(movie.Type)}</div>
      </div>
    `;
    item.addEventListener("click", () => {
      dom.mainSearchInput.value = movie.Title;
      hideSuggestions();
      performSearch(movie.Title);
    });
    dom.searchSuggestions.appendChild(item);
  });

  dom.searchSuggestions.classList.add("visible");
}

function hideSuggestions() {
  dom.searchSuggestions.classList.remove("visible");
  dom.searchSuggestions.innerHTML = "";
}

async function fetchSuggestions(query) {
  if (!query || query.length < 2) { hideSuggestions(); return; }
  try {
    const data = await fetchFromOMDB({ s: query });
    showSuggestions(data.Search);
  } catch {
    hideSuggestions();
  }
}

// ─── 14. UI State Helpers ─────────────────────────────────────────────────────
function showLoading(visible) {
  dom.loadingContainer.style.display = visible ? "block" : "none";
  if (visible) dom.resultsGrid.innerHTML = "";
}

function showError(msg) {
  dom.alertContainer.style.display = "block";
  dom.alertMessage.textContent = msg;
}

function hideAllStates() {
  dom.alertContainer.style.display = "none";
  dom.emptyState.style.display = "none";
  dom.welcomeState.style.display = "none";
  dom.paginationContainer.style.display = "none";
  dom.sectionHeader.style.display = "none";
}

function showEmptyState() {
  dom.emptyState.style.display = "block";
  dom.paginationContainer.style.display = "none";
}

// ─── 15. Year Filter Population ──────────────────────────────────────────────
function populateYearFilter() {
  const currentYear = new Date().getFullYear();
  for (let y = currentYear; y >= 1900; y--) {
    const opt = document.createElement("option");
    opt.value = y;
    opt.textContent = y;
    dom.yearFilter.appendChild(opt);
  }
}

// ─── 16. Navbar Scroll Effect ─────────────────────────────────────────────────
function initNavbarScroll() {
  const onScroll = () => {
    if (window.scrollY > 50) {
      dom.mainNavbar.classList.add("scrolled");
    } else {
      dom.mainNavbar.classList.remove("scrolled");
    }
  };
  window.addEventListener("scroll", onScroll, { passive: true });
}

// ─── 17. Event Bindings ──────────────────────────────────────────────────────
function bindEvents() {
  // Main search form submit
  dom.mainSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = dom.mainSearchInput.value.trim();
    if (q) performSearch(q, 1);
  });

  // Navbar search form submit
  dom.navbarSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const q = dom.navbarSearchInput.value.trim();
    if (q) {
      dom.mainSearchInput.value = q;
      performSearch(q, 1);
      dom.navbarSearchInput.value = "";
    }
  });

  // Type filter change
  dom.typeFilter.addEventListener("change", () => {
    state.currentType = dom.typeFilter.value;
    if (state.currentQuery) performSearch(state.currentQuery, 1);
  });

  // Year filter change
  dom.yearFilter.addEventListener("change", () => {
    state.currentYear = dom.yearFilter.value;
    if (state.currentQuery) performSearch(state.currentQuery, 1);
  });

  // Sort change
  dom.sortSelect.addEventListener("change", () => {
    state.currentSort = dom.sortSelect.value;
    if (state.allCurrentResults.length > 0) {
      renderCards(sortResults([...state.allCurrentResults]));
    }
  });

  // View toggle
  dom.gridViewBtn.addEventListener("click", () => {
    state.viewMode = "grid";
    dom.gridViewBtn.classList.add("active");
    dom.listViewBtn.classList.remove("active");
    if (state.allCurrentResults.length > 0) {
      renderCards(sortResults([...state.allCurrentResults]));
    }
  });

  dom.listViewBtn.addEventListener("click", () => {
    state.viewMode = "list";
    dom.listViewBtn.classList.add("active");
    dom.gridViewBtn.classList.remove("active");
    if (state.allCurrentResults.length > 0) {
      renderCards(sortResults([...state.allCurrentResults]));
    }
  });

  // Clear favorites
  dom.clearFavoritesBtn.addEventListener("click", () => {
    if (confirm("Clear all favorites?")) {
      state.favorites = [];
      saveFavorites();
      renderFavorites();
      showToast("All favorites cleared.", "info");
    }
  });

  // Quick tags (hero)
  document.querySelectorAll(".quick-tag").forEach((tag) => {
    tag.addEventListener("click", () => {
      const q = tag.dataset.query;
      dom.mainSearchInput.value = q;
      performSearch(q);
    });
  });

  // Category chips (welcome state)
  document.querySelectorAll(".category-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const q = chip.dataset.query;
      dom.mainSearchInput.value = q;
      performSearch(q);
    });
  });

  // Footer category links
  document.querySelectorAll(".footer-category-link").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const q = link.dataset.query;
      dom.mainSearchInput.value = q;
      performSearch(q);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  // Search suggestions with debounce
  dom.mainSearchInput.addEventListener("input", () => {
    clearTimeout(state.suggestionDebounceTimer);
    const q = dom.mainSearchInput.value.trim();
    state.suggestionDebounceTimer = setTimeout(() => {
      fetchSuggestions(q);
    }, 350);
  });

  // Hide suggestions on outside click
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".search-box-container")) {
      hideSuggestions();
    }
  });

  // Close suggestions on Escape
  dom.mainSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") hideSuggestions();
  });
}

// ─── 18. Helpers ──────────────────────────────────────────────────────────────
function capitalizeFirst(str) {
  if (!str) return "";
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ─── 19. Init ─────────────────────────────────────────────────────────────────
function init() {
  // Copyright year
  if (dom.copyrightYear) dom.copyrightYear.textContent = new Date().getFullYear();

  // Year filter options
  populateYearFilter();

  // Load favorites from localStorage
  loadFavorites();
  renderFavorites();

  // Navbar scroll
  initNavbarScroll();

  // Bind all event listeners
  bindEvents();

  // Show API key warning on load
  if (!CONFIG.OMDB_API_KEY || CONFIG.OMDB_API_KEY === "YOUR_API_KEY_HERE") {
    const banner = document.createElement("div");
    banner.className = "custom-alert";
    banner.style.cssText = `
      position: fixed;
      bottom: 80px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 9998;
      min-width: 340px;
      max-width: 90vw;
      animation: fadeInUp 0.4s ease;
    `;
    banner.innerHTML = `
      <i class="bi bi-key-fill alert-icon" style="color: var(--brand-accent);"></i>
      <span>
        <strong>API key not set.</strong> Open <code>config.js</code> and add your free
        <a href="https://www.omdbapi.com/apikey.aspx" target="_blank" style="color: var(--brand-accent);">OMDB API key</a>
        to start searching.
      </span>
    `;
    document.body.appendChild(banner);
    setTimeout(() => banner.remove(), 8000);
  }
}

// Run on DOM ready
document.addEventListener("DOMContentLoaded", init);
