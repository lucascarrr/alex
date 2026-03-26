const listEl = document.getElementById("list");
const emptyMsg = document.getElementById("empty-msg");
const saveBtn = document.getElementById("save-btn");
const statusEl = document.getElementById("status");

let clickTimer = null;
let dragSrcIndex = null;

function showStatus(message, type) {
  statusEl.textContent = message;
  statusEl.className = `status ${type}`;
  setTimeout(() => {
    statusEl.className = "status hidden";
  }, 2000);
}

function renderList(items) {
  listEl.innerHTML = "";

  if (items.length === 0) {
    emptyMsg.classList.remove("hidden");
    return;
  }

  emptyMsg.classList.add("hidden");

  items.forEach((item, index) => {
    const li = document.createElement("li");
    li.draggable = true;
    li.dataset.index = index;

    // Drag events
    li.addEventListener("dragstart", (e) => {
      dragSrcIndex = index;
      li.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move";
    });

    li.addEventListener("dragend", () => {
      li.classList.remove("dragging");
      document.querySelectorAll("li.drag-over").forEach((el) =>
        el.classList.remove("drag-over")
      );
      dragSrcIndex = null;
    });

    li.addEventListener("dragover", (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      if (index !== dragSrcIndex) {
        li.classList.add("drag-over");
      }
    });

    li.addEventListener("dragleave", () => {
      li.classList.remove("drag-over");
    });

    li.addEventListener("drop", async (e) => {
      e.preventDefault();
      li.classList.remove("drag-over");
      if (dragSrcIndex === null || dragSrcIndex === index) return;
      const items = await getItems();
      const [moved] = items.splice(dragSrcIndex, 1);
      items.splice(index, 0, moved);
      await saveItems(items);
      renderList(items);
    });

    const info = document.createElement("div");
    info.className = "info";

    const title = document.createElement("span");
    title.className = "title";
    title.textContent = item.customTitle || item.title || item.url;

    // Single click = navigate, double click = rename
    title.addEventListener("click", (e) => {
      if (clickTimer) {
        clearTimeout(clickTimer);
        clickTimer = null;
        // Double click — enter rename mode
        startRename(title, item);
      } else {
        clickTimer = setTimeout(() => {
          clickTimer = null;
          window.open(item.url, "_blank");
        }, 250);
      }
    });

    const url = document.createElement("span");
    url.className = "url";
    url.textContent = item.url;

    const date = document.createElement("span");
    date.className = "date";
    date.textContent = new Date(item.savedAt).toLocaleDateString();

    info.appendChild(title);
    info.appendChild(url);
    info.appendChild(date);

    const removeBtn = document.createElement("button");
    removeBtn.className = "remove-btn";
    removeBtn.title = "Remove";
    removeBtn.textContent = "\u00d7";
    removeBtn.addEventListener("click", () => removeItem(item.url));

    li.appendChild(info);
    li.appendChild(removeBtn);
    listEl.appendChild(li);
  });
}

function startRename(titleEl, item) {
  const input = document.createElement("input");
  input.className = "title-input";
  input.value = item.customTitle || item.title || item.url;

  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") input.blur();
    if (ev.key === "Escape") {
      input.dataset.cancelled = "true";
      input.blur();
    }
  });

  input.addEventListener("blur", async () => {
    if (input.dataset.cancelled) {
      renderList(await getItems());
      return;
    }
    const newName = input.value.trim();
    if (newName && newName !== (item.customTitle || item.title || item.url)) {
      const items = await getItems();
      const match = items.find((i) => i.url === item.url);
      if (match) {
        match.customTitle = newName;
        await saveItems(items);
      }
    }
    renderList(await getItems());
  });

  titleEl.replaceWith(input);
  input.focus();
  input.select();
}

function getItems() {
  return new Promise((resolve) => {
    chrome.storage.local.get({ readingList: [] }, (data) => {
      resolve(data.readingList);
    });
  });
}

function saveItems(items) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ readingList: items }, resolve);
  });
}

async function removeItem(url) {
  const items = await getItems();
  const updated = items.filter((item) => item.url !== url);
  await saveItems(updated);
  renderList(updated);
}

saveBtn.addEventListener("click", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab || !tab.url) {
    showStatus("Cannot save this page.", "error");
    return;
  }

  const items = await getItems();
  const alreadySaved = items.some((item) => item.url === tab.url);

  if (alreadySaved) {
    showStatus("Already in your list!", "error");
    return;
  }

  items.unshift({
    title: tab.title,
    url: tab.url,
    savedAt: Date.now(),
  });

  await saveItems(items);
  renderList(items);
  showStatus("Page saved!", "success");
});

// Close button (side panel only)
const closeBtn = document.getElementById("close-btn");
if (closeBtn) {
  closeBtn.addEventListener("click", () => window.close());
}

// Load list on open
getItems().then(renderList);
