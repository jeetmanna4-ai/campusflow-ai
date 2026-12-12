import { apiRequest } from "./api.js";

const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const CATEGORY_META = {
    Breakfast: { label: "A. Breakfast Schedule", pill: "pill-amber" },
    Academic: { label: "B. Academic Schedule", pill: "pill-sky" },
    Lunch: { label: "C. Lunch Schedule", pill: "pill-emerald" },
    Evening: { label: "D. Evening Schedule", pill: "pill-cyan" },
    Dinner: { label: "E. Dinner Schedule", pill: "pill" }
};

function defaultImageForCategory(cat) {
    const c = String(cat || "").toLowerCase();
    if (c === "breakfast") return "/images/food/poha.jpg";
    if (c === "lunch" || c === "dinner") return "/images/food/veg-thali.jpg";
    if (c === "beverages") return "/images/food/beverages.jpg";
    return "/images/food/samosa.jpg";
}

function statusBadgeInfo(status) {
    if (status === "Sold Out") return { cls: "pill pill-rose", label: "Sold Out" };
    if (status === "Not Available") return { cls: "pill pill-amber", label: "Not Available" };
    return { cls: "pill pill-emerald", label: "Available" };
}

export function initCampusServices({ getUser, showToast, el, getMemory = () => ({}), saveMemory = () => {} }) {
    let memorySynced = false;
    let currentCanteenItems = [];
    let currentCanteenInfo = {};
    let activePreorderItem = null;
    let activeDetailsItem = null;

    let selectedTtDay = (() => {
        const jsDay = new Date().getDay();
        return jsDay >= 1 && jsDay <= 6 ? DAYS_OF_WEEK[jsDay - 1] : "Monday";
    })();

    const todayName = (() => {
        const jsDay = new Date().getDay();
        return jsDay >= 1 && jsDay <= 6 ? DAYS_OF_WEEK[jsDay - 1] : "";
    })();

    let ttSearchFilter = { course: "", branch: "", section: "" };

    function syncInitialPreferencesFromMemory() {
        if (memorySynced) return;
        const mem = getMemory() || {};
        if (mem.timetableDay && DAYS_OF_WEEK.includes(mem.timetableDay)) {
            selectedTtDay = mem.timetableDay;
        }
        if (mem.timetableFilter && typeof mem.timetableFilter === "object") {
            ttSearchFilter = {
                course: mem.timetableFilter.course || "",
                branch: mem.timetableFilter.branch || "",
                section: mem.timetableFilter.section || ""
            };
            const cEl = document.getElementById("ttSearchCourse");
            const bEl = document.getElementById("ttSearchBranch");
            const sEl = document.getElementById("ttSearchSection");
            if (cEl && ttSearchFilter.course) cEl.value = ttSearchFilter.course;
            if (bEl && ttSearchFilter.branch) bEl.value = ttSearchFilter.branch;
            if (sEl && ttSearchFilter.section) sEl.value = ttSearchFilter.section;
        }
        if (mem.canteenFilters) {
            const catEl = document.getElementById("canteenCatSelect");
            const dayEl = document.getElementById("canteenDaySelect");
            const stEl = document.getElementById("canteenStatusSelect");
            if (catEl && mem.canteenFilters.category) catEl.value = mem.canteenFilters.category;
            if (dayEl && mem.canteenFilters.day) dayEl.value = mem.canteenFilters.day;
            if (stEl && mem.canteenFilters.status) stEl.value = mem.canteenFilters.status;
        }
        memorySynced = true;
    }

    function isStaff() {
        return ["admin", "faculty"].includes(getUser()?.role);
    }

    function verificationBadge(status) {
        if (status === "Verified") return el("span", "pill pill-emerald", "Verified");
        if (status === "Estimated") return el("span", "pill pill-amber", "Estimated");
        return el("span", "pill", "Information not yet updated");
    }

    // ---------- FOOD DETAILS & 30% PRE-ORDER MODALS ----------

    function openFoodDetailsModal(item) {
        activeDetailsItem = item;
        const modal = document.getElementById("canteenFoodModal");
        if (!modal) return;

        const st = statusBadgeInfo(item.availabilityStatus);
        document.getElementById("cfModalCategoryPill").textContent = `${item.meal_category} • ${item.foodType || "Veg"}`;
        document.getElementById("cfModalTitle").textContent = item.item_name;
        const stEl = document.getElementById("cfModalStatusPill");
        stEl.className = st.cls;
        stEl.textContent = st.label;

        const imgWrap = document.getElementById("cfModalImageWrap");
        imgWrap.innerHTML = "";
        const img = document.createElement("img");
        img.src = item.imageUrl || defaultImageForCategory(item.meal_category);
        img.alt = item.item_name;
        img.decoding = "async";
        imgWrap.appendChild(img);

        document.getElementById("cfModalDesc").textContent =
            item.description || "Freshly prepared campus food item served at JNCT Canteen & Food Court.";

        const specs = document.getElementById("cfModalSpecs");
        specs.innerHTML = "";
        [
            ["Serving Size", item.servingSize || "1 Serving"],
            ["Preparation Time", item.prepTime || "10 mins"],
            ["Nutrition & Spice", `${item.calories || "Standard"} • Spice: ${item.spiceLevel || "Mild"}`]
        ].forEach(([lbl, val]) => {
            const box = el("div", "building-meta-box");
            box.appendChild(el("small", "", lbl));
            box.appendChild(el("strong", "", val));
            specs.appendChild(box);
        });

        document.getElementById("cfModalIngredients").textContent =
            `Key Ingredients: ${item.ingredients || "Fresh kitchen ingredients prepared daily."}`;

        const splitBox = document.getElementById("cfModalPriceSplit");
        splitBox.innerHTML = "";
        if (item.priceAmount > 0) {
            splitBox.appendChild(el("strong", "", `Full Price: Rs. ${item.priceAmount} per serving`));
            splitBox.appendChild(el("span", "", `Pre-Order Advance (30% Pay Now): Rs. ${item.deposit30Amount}`));
            splitBox.appendChild(el("span", "", `Balance at Pickup Counter (70%): Rs. ${item.balance70Amount}`));
        } else {
            splitBox.appendChild(el("strong", "", `Price: ${item.price_label || "Information not yet updated"}`));
        }

        const orderBtn = document.getElementById("cfModalOrderBtn");
        const canOrder = item.availabilityStatus === "Available" && item.priceAmount > 0;
        orderBtn.disabled = !canOrder;
        orderBtn.textContent =
            item.availabilityStatus === "Available"
                ? `Pre-Order Now (Pay 30% • Rs. ${item.deposit30Amount})`
                : `Unavailable (${item.availabilityStatus})`;

        modal.hidden = false;
    }

    function updatePreorderBreakdown() {
        if (!activePreorderItem) return;
        const qty = Math.max(1, Math.min(10, Number(document.getElementById("poQuantity")?.value) || 1));
        const unit = activePreorderItem.priceAmount || 0;
        const total = +(unit * qty).toFixed(2);
        const deposit30 = +(total * 0.3).toFixed(2);
        const balance70 = +(total - deposit30).toFixed(2);

        const box = document.getElementById("poBreakdownBox");
        if (box) {
            box.innerHTML = "";
            box.appendChild(el("strong", "", `Payment Breakdown (${qty} x Rs. ${unit})`));
            box.appendChild(el("span", "", `Total Order Value: Rs. ${total}`));
            const depLine = el("strong", "", `Pay Now (30% Advance): Rs. ${deposit30}`);
            depLine.style.color = "var(--success)";
            box.appendChild(depLine);
            box.appendChild(el("span", "", `Pay Balance at Counter (70%): Rs. ${balance70}`));
        }
        const subBtn = document.getElementById("poSubmitBtn");
        if (subBtn) subBtn.textContent = `Pay Rs. ${deposit30} (30%) & Confirm Pre-Order`;
    }

    function openPreorderModal(item) {
        if (item.availabilityStatus !== "Available" || item.priceAmount <= 0) {
            showToast(`"${item.item_name}" is currently ${item.availabilityStatus}.`, "error");
            return;
        }
        activePreorderItem = item;
        document.getElementById("poItemId").value = item.id;
        document.getElementById("poItemTitle").textContent = `Pre-Order: ${item.item_name}`;
        document.getElementById("poQuantity").value = "1";
        document.getElementById("poNotes").value = "";
        updatePreorderBreakdown();
        document.getElementById("canteenPreorderModal").hidden = false;
    }

    document.getElementById("closeCanteenFoodModal")?.addEventListener("click", () => {
        document.getElementById("canteenFoodModal").hidden = true;
    });
    document.getElementById("cfModalCloseBtn")?.addEventListener("click", () => {
        document.getElementById("canteenFoodModal").hidden = true;
    });
    document.getElementById("cfModalOrderBtn")?.addEventListener("click", () => {
        document.getElementById("canteenFoodModal").hidden = true;
        if (activeDetailsItem) openPreorderModal(activeDetailsItem);
    });
    document.getElementById("closePreorderModal")?.addEventListener("click", () => {
        document.getElementById("canteenPreorderModal").hidden = true;
    });
    document.getElementById("poCancelBtn")?.addEventListener("click", () => {
        document.getElementById("canteenPreorderModal").hidden = true;
    });
    document.getElementById("poQuantity")?.addEventListener("input", updatePreorderBreakdown);

    document.getElementById("canteenPreorderForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = document.getElementById("poSubmitBtn");
        btn.disabled = true;
        const orig = btn.textContent;
        btn.textContent = "Processing 30% Advance...";
        try {
            const res = await apiRequest("/api/campus/canteen/preorders", {
                method: "POST",
                body: JSON.stringify({
                    itemId: document.getElementById("poItemId").value,
                    quantity: Number(document.getElementById("poQuantity").value),
                    pickupSlot: document.getElementById("poPickupSlot").value,
                    paymentMethod: document.getElementById("poPaymentMethod").value,
                    notes: document.getElementById("poNotes").value.trim()
                })
            });
            document.getElementById("canteenPreorderModal").hidden = true;
            showToast(res.message);
            await loadCanteen();
        } catch (err) {
            showToast(err.message || "Unable to place pre-order.", "error");
        } finally {
            btn.disabled = false;
            btn.textContent = orig;
        }
    });

    // ---------- STAFF ITEM EDITOR ----------

    function startEditCanteenItem(item) {
        const editIdEl = document.getElementById("canItemEditId");
        if (!editIdEl) return;
        editIdEl.value = item.id;
        document.getElementById("canNewCat").value = item.meal_category || "Snacks";
        document.getElementById("canNewStatus").value = item.availabilityStatus || "Available";
        document.getElementById("canNewDay").value = item.day_of_week || "Daily";
        document.getElementById("canNewName").value = item.item_name || "";
        document.getElementById("canNewPrice").value = item.priceAmount > 0 ? item.priceAmount : "";
        document.getElementById("canNewServing").value = item.servingSize || "";
        document.getElementById("canNewPrep").value = item.prepTime || "";
        document.getElementById("canNewIngredients").value = item.ingredients || "";
        document.getElementById("canNewImage").value = item.imageUrl || "";
        document.getElementById("canNewDesc").value = item.description || "";
        document.getElementById("canNewSpecial").checked = Boolean(item.isDailySpecial);
        document.getElementById("canItemSubmitBtn").textContent = "Update Food Item";
        document.getElementById("canItemCancelBtn").hidden = false;
        document.getElementById("canteenAddItemForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function resetCanteenItemForm() {
        const editIdEl = document.getElementById("canItemEditId");
        if (editIdEl) editIdEl.value = "";
        document.getElementById("canteenAddItemForm")?.reset();
        const submitBtn = document.getElementById("canItemSubmitBtn");
        const cancelBtn = document.getElementById("canItemCancelBtn");
        if (submitBtn) submitBtn.textContent = "Add Food Item";
        if (cancelBtn) cancelBtn.hidden = true;
    }

    document.getElementById("canItemCancelBtn")?.addEventListener("click", resetCanteenItemForm);

    function renderMyPreorders(orders) {
        const box = document.getElementById("canteenMyOrdersList");
        if (!box) return;
        box.innerHTML = "";
        if (!orders.length) {
            box.appendChild(
                el("div", "empty-state", "No pre-orders yet. Select any Available snack or meal above and pay 30% to reserve.")
            );
            return;
        }
        orders.forEach((o) => {
            const row = el("div", "");
            row.style.cssText =
                "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; padding:12px 14px; border-radius:12px; background:var(--surface-soft); border:1px solid var(--border-soft);";
            const left = el("div", "");
            left.appendChild(el("strong", "", `${o.id} • ${o.item_name} (Qty ${o.quantity})`));
            const sub = el(
                "div",
                "",
                `Total: Rs. ${o.total_amount} • Paid (30%): Rs. ${o.deposit_paid} • Due at Pickup (70%): Rs. ${o.balance_due} • Slot: ${o.pickup_slot} • Ref: ${o.payment_reference}`
            );
            sub.style.cssText = "font-size:0.79rem; color:var(--text-secondary); margin-top:3px;";
            left.appendChild(sub);

            const right = el("div", "");
            right.style.cssText = "display:flex; gap:8px; align-items:center; flex-wrap:wrap;";
            const stCls =
                o.order_status === "Cancelled"
                    ? "pill pill-rose"
                    : o.order_status.includes("Ready")
                        ? "pill pill-sky"
                        : "pill pill-emerald";
            right.appendChild(el("span", stCls, o.order_status));
            if (o.order_status === "Confirmed (30% Paid)") {
                const cancelBtn = el("button", "btn btn-ghost btn-sm", "Cancel");
                cancelBtn.addEventListener("click", async () => {
                    cancelBtn.disabled = true;
                    try {
                        await apiRequest(`/api/campus/canteen/orders/${o.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ orderStatus: "Cancelled" })
                        });
                        showToast(`Pre-order ${o.id} cancelled.`);
                        loadCanteen();
                    } catch (err) {
                        showToast(err.message, "error");
                        cancelBtn.disabled = false;
                    }
                });
                right.appendChild(cancelBtn);
            }
            row.appendChild(left);
            row.appendChild(right);
            box.appendChild(row);
        });
    }

    async function loadStaffPreorders() {
        const staffBox = document.getElementById("canteenStaffOrdersList");
        if (!staffBox || !isStaff()) return;
        try {
            const res = await apiRequest("/api/campus/canteen/orders?scope=all");
            staffBox.innerHTML = "";
            if (!res.orders?.length) {
                staffBox.appendChild(el("div", "empty-state", "No student pre-orders in queue."));
                return;
            }
            res.orders.slice(0, 20).forEach((o) => {
                const row = el("div", "");
                row.style.cssText =
                    "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; padding:10px 12px; border-radius:10px; background:var(--surface-soft); border:1px solid var(--border-soft);";
                row.appendChild(
                    el("span", "", `${o.id} • ${o.student_name} (${o.department}) — ${o.item_name} x${o.quantity} • Paid Rs. ${o.deposit_paid} / Due Rs. ${o.balance_due} • ${o.pickup_slot} [${o.order_status}]`)
                );
                const acts = el("div", "");
                acts.style.cssText = "display:flex; gap:6px; flex-wrap:wrap;";
                if (o.order_status === "Confirmed (30% Paid)") {
                    const readyBtn = el("button", "btn btn-secondary btn-sm", "Mark Ready");
                    readyBtn.addEventListener("click", async () => {
                        await apiRequest(`/api/campus/canteen/orders/${o.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ orderStatus: "Ready for Pickup" })
                        });
                        showToast(`Order ${o.id} marked Ready for Pickup.`);
                        loadCanteen();
                    });
                    acts.appendChild(readyBtn);
                }
                if (o.order_status !== "Completed (100% Paid)" && o.order_status !== "Cancelled") {
                    const doneBtn = el("button", "btn btn-primary btn-sm", "Picked Up (Paid 100%)");
                    doneBtn.addEventListener("click", async () => {
                        await apiRequest(`/api/campus/canteen/orders/${o.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({ orderStatus: "Completed (100% Paid)" })
                        });
                        showToast(`Order ${o.id} completed.`);
                        loadCanteen();
                    });
                    acts.appendChild(doneBtn);
                }
                row.appendChild(acts);
                staffBox.appendChild(row);
            });
        } catch {
            // Non-blocking
        }
    }

    async function loadCanteen() {
        syncInitialPreferencesFromMemory();
        try {
            const data = await apiRequest("/api/campus/canteen");
            const info = data.info || {};
            currentCanteenInfo = info;
            currentCanteenItems = data.items || [];

            const infoBox = document.getElementById("canteenInfoBanner");
            if (infoBox) {
                infoBox.innerHTML = "";
                const head = el("div", "");
                head.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;";
                head.appendChild(el("h3", "", info.canteen_name || "JNCT Canteen & Food Court"));
                head.appendChild(verificationBadge(info.verification_status));
                infoBox.appendChild(head);

                const grid = el("div", "grid-3");
                [
                    ["Opening Time", info.opening_hours || "Information not yet updated"],
                    ["Closing Time", info.closing_hours || "Information not yet updated"],
                    ["Contact Info", info.contact_info || "Information not yet updated"]
                ].forEach(([lbl, val]) => {
                    const b = el("div", "building-meta-box");
                    b.appendChild(el("small", "", lbl));
                    b.appendChild(el("strong", "", val));
                    grid.appendChild(b);
                });
                infoBox.appendChild(grid);
                if (info.location_note) {
                    const loc = el("p", "", `Location: ${info.location_note}`);
                    loc.style.cssText = "font-size:0.82rem; color:var(--text-secondary); margin-top:8px;";
                    infoBox.appendChild(loc);
                }
            }

            // Availability Status Summary Strip
            const countsEl = document.getElementById("canteenStatusCounts");
            if (countsEl) {
                countsEl.innerHTML = "";
                const availN = currentCanteenItems.filter((i) => i.availabilityStatus === "Available").length;
                const soldN = currentCanteenItems.filter((i) => i.availabilityStatus === "Sold Out").length;
                const notAvailN = currentCanteenItems.filter((i) => i.availabilityStatus === "Not Available").length;
                countsEl.appendChild(el("span", "pill pill-emerald", `Available: ${availN}`));
                countsEl.appendChild(el("span", "pill pill-rose", `Sold Out: ${soldN}`));
                countsEl.appendChild(el("span", "pill pill-amber", `Not Available: ${notAvailN}`));
            }

            const qFilter = (document.getElementById("canteenSearchInput")?.value || "").trim().toLowerCase();
            const catFilter = document.getElementById("canteenCatSelect")?.value || "All";
            const statusFilter = document.getElementById("canteenStatusSelect")?.value || "All";
            const dayFilter = document.getElementById("canteenDaySelect")?.value || "All";

            const filtered = currentCanteenItems.filter((item) => {
                if (catFilter !== "All" && item.meal_category !== catFilter) return false;
                if (statusFilter !== "All" && item.availabilityStatus !== statusFilter) return false;
                if (dayFilter !== "All" && item.day_of_week !== dayFilter) return false;
                if (qFilter) {
                    const hay = `${item.item_name} ${item.meal_category} ${item.ingredients} ${item.description}`.toLowerCase();
                    if (!hay.includes(qFilter)) return false;
                }
                return true;
            });

            const list = document.getElementById("canteenMenuGrid");
            if (list) {
                list.innerHTML = "";
                if (!filtered.length) {
                    list.appendChild(el("div", "empty-state", "No snacks or food items match your filters."));
                } else {
                    filtered.forEach((item) => {
                        const isAvail = item.availabilityStatus === "Available";
                        const card = el("article", `card-3d card-3d-hover food-card${isAvail ? "" : " is-unavailable"}`);

                        // Photo Banner
                        const photoWrap = el("div", "food-photo-wrap");
                        const img = document.createElement("img");
                        img.className = "food-photo";
                        img.src = item.imageUrl || defaultImageForCategory(item.meal_category);
                        img.alt = item.item_name;
                        img.loading = "lazy";
                        img.decoding = "async";
                        photoWrap.appendChild(img);

                        const badges = el("div", "food-photo-badges");
                        const typeChip = el("span", "food-type-chip");
                        const dot = el("span", "veg-dot");
                        typeChip.appendChild(dot);
                        typeChip.appendChild(document.createTextNode(`${item.meal_category} • ${item.foodType || "Veg"}`));
                        badges.appendChild(typeChip);

                        const stMeta = statusBadgeInfo(item.availabilityStatus);
                        badges.appendChild(el("span", stMeta.cls, stMeta.label));
                        photoWrap.appendChild(badges);
                        card.appendChild(photoWrap);

                        // Body
                        const body = el("div", "food-card-body");
                        body.appendChild(el("h4", "", item.item_name));

                        const metaStrip = el("div", "food-meta-strip");
                        metaStrip.appendChild(el("span", "", `Prep: ${item.prepTime || "10 mins"}`));
                        metaStrip.appendChild(el("span", "", `• ${item.servingSize || "1 Serving"}`));
                        if (item.calories) metaStrip.appendChild(el("span", "", `• ${item.calories}`));
                        body.appendChild(metaStrip);

                        if (item.description) {
                            const desc = el("p", "", item.description);
                            desc.style.cssText = "font-size:0.8rem; color:var(--text-secondary); line-height:1.45;";
                            body.appendChild(desc);
                        }
                        if (item.ingredients) {
                            const ing = el("div", "", `Ingredients: ${item.ingredients}`);
                            ing.style.cssText = "font-size:0.75rem; color:var(--text-muted);";
                            body.appendChild(ing);
                        }

                        // Price + 30% Advance Pre-Order Row
                        const priceRow = el("div", "food-price-row");
                        if (item.priceAmount > 0) {
                            const pStrong = el("strong", "", `Rs. ${item.priceAmount}`);
                            pStrong.style.cssText = "font-size:1.05rem; color:var(--sky-600);";
                            priceRow.appendChild(pStrong);
                            priceRow.appendChild(
                                el("span", "pill pill-emerald", `Pre-order 30%: Rs. ${item.deposit30Amount}`)
                            );
                        } else {
                            priceRow.appendChild(el("strong", "", item.price_label || "Information not yet updated"));
                        }
                        body.appendChild(priceRow);

                        // Actions Row
                        const btnRow = el("div", "");
                        btnRow.style.cssText = "display:flex; gap:8px; flex-wrap:wrap; margin-top:auto;";
                        const detBtn = el("button", "btn btn-secondary btn-sm", "Food Details");
                        detBtn.addEventListener("click", () => openFoodDetailsModal(item));
                        btnRow.appendChild(detBtn);

                        const orderBtn = el(
                            "button",
                            `btn ${isAvail ? "btn-primary" : "btn-ghost"} btn-sm`,
                            isAvail && item.priceAmount > 0
                                ? `Pre-Order (Pay 30%)`
                                : item.availabilityStatus
                        );
                        orderBtn.disabled = !isAvail || item.priceAmount <= 0;
                        orderBtn.addEventListener("click", () => openPreorderModal(item));
                        btnRow.appendChild(orderBtn);
                        body.appendChild(btnRow);

                        // Staff / Admin Controls
                        if (isStaff()) {
                            const admRow = el("div", "");
                            admRow.style.cssText = "display:flex; gap:6px; flex-wrap:wrap; margin-top:8px; padding-top:8px; border-top:1px solid var(--border-soft);";

                            const stSel = document.createElement("select");
                            stSel.style.cssText = "padding:4px 8px; border-radius:8px; border:1px solid var(--border-soft); background:var(--input-bg); font-size:0.76rem;";
                            ["Available", "Sold Out", "Not Available"].forEach((s) => stSel.add(new Option(s, s)));
                            stSel.value = item.availabilityStatus;
                            stSel.addEventListener("change", async () => {
                                await apiRequest(`/api/campus/canteen/items/${item.id}`, {
                                    method: "PATCH",
                                    body: JSON.stringify({ availabilityStatus: stSel.value })
                                });
                                showToast(`"${item.item_name}" marked ${stSel.value}.`);
                                loadCanteen();
                            });
                            admRow.appendChild(stSel);

                            const editBtn = el("button", "btn btn-ghost btn-sm", "Edit");
                            editBtn.addEventListener("click", () => startEditCanteenItem(item));
                            admRow.appendChild(editBtn);

                            if (getUser()?.role === "admin") {
                                const delBtn = el("button", "btn btn-danger btn-sm", "Delete");
                                delBtn.addEventListener("click", async () => {
                                    delBtn.disabled = true;
                                    try {
                                        await apiRequest(`/api/campus/canteen/items/${item.id}`, { method: "DELETE" });
                                        showToast("Food item removed.");
                                        loadCanteen();
                                    } catch (err) {
                                        showToast(err.message, "error");
                                        delBtn.disabled = false;
                                    }
                                });
                                admRow.appendChild(delBtn);
                            }
                            body.appendChild(admRow);
                        }

                        card.appendChild(body);
                        list.appendChild(card);
                    });
                }
            }

            renderMyPreorders(data.myOrders || []);
            const schedulePanel = document.getElementById("canteenMealSchedulePanel");
            if (schedulePanel && !schedulePanel.hidden) {
                renderDailyMealSchedulePanel();
            }

            const adminPanel = document.getElementById("canteenAdminPanel");
            if (adminPanel) {
                adminPanel.hidden = !isStaff();
                if (isStaff()) {
                    document.getElementById("canOpenInput").value = info.opening_hours || "";
                    document.getElementById("canCloseInput").value = info.closing_hours || "";
                    document.getElementById("canContactInput").value = info.contact_info || "";
                    loadStaffPreorders();
                }
            }
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    function persistCanteenFilters() {
        const category = document.getElementById("canteenCatSelect")?.value || "All";
        const day = document.getElementById("canteenDaySelect")?.value || "All";
        const status = document.getElementById("canteenStatusSelect")?.value || "All";
        saveMemory({ canteenFilters: { category, day, status } });
        loadCanteen();
    }

    function renderDailyMealSchedulePanel() {
        const panel = document.getElementById("canteenMealSchedulePanel");
        if (!panel) return;
        panel.innerHTML = "";

        const head = el("div", "");
        head.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:12px;";
        const titleWrap = el("div", "");
        titleWrap.appendChild(el("h3", "", "Daily Canteen Meal & Snack Schedule"));
        const hoursText = currentCanteenInfo.opening_hours && currentCanteenInfo.closing_hours
            ? `Canteen Hours: ${currentCanteenInfo.opening_hours} – ${currentCanteenInfo.closing_hours}`
            : "Canteen Hours: Information not yet updated";
        const sub = el("p", "", hoursText);
        sub.style.cssText = "font-size:0.8rem; color:var(--text-muted); margin-top:2px;";
        titleWrap.appendChild(sub);
        head.appendChild(titleWrap);

        const closeBtn = el("button", "btn btn-ghost btn-sm", "Close Schedule");
        closeBtn.type = "button";
        closeBtn.addEventListener("click", () => {
            panel.hidden = true;
            const toggleBtn = document.getElementById("viewDailyMealScheduleBtn");
            if (toggleBtn) {
                toggleBtn.setAttribute("aria-expanded", "false");
                toggleBtn.textContent = "View Daily Meal Schedule";
            }
        });
        head.appendChild(closeBtn);
        panel.appendChild(head);

        const categories = ["Breakfast", "Snacks", "Lunch", "Beverages", "Dinner"];
        const grid = el("div", "grid-3");
        let renderedAny = false;

        categories.forEach((cat) => {
            const items = currentCanteenItems.filter((item) => item.meal_category === cat);
            if (!items.length) return;
            renderedAny = true;

            const card = el("div", "building-meta-box");
            card.style.cssText = "display:flex; flex-direction:column; gap:8px; padding:12px;";

            const cardHead = el("div", "");
            cardHead.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:6px;";
            cardHead.appendChild(el("strong", "", cat));
            const availCount = items.filter((i) => i.availabilityStatus === "Available").length;
            cardHead.appendChild(el("span", availCount > 0 ? "pill pill-emerald" : "pill pill-amber", `${availCount}/${items.length} Available`));
            card.appendChild(cardHead);

            const list = el("ul", "");
            list.style.cssText = "list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:6px; font-size:0.8rem;";
            items.slice(0, 5).forEach((item) => {
                const li = el("li", "");
                li.style.cssText = "display:flex; justify-content:space-between; align-items:center; gap:8px; border-bottom:1px solid var(--border-soft); padding-bottom:4px;";
                const nameSpan = el("span", "", `${item.item_name} (${item.day_of_week || "Daily"})`);
                const badge = statusBadgeInfo(item.availabilityStatus);
                const rightSpan = el("span", badge.cls, item.priceAmount > 0 ? `Rs.${item.priceAmount} · ${badge.label}` : badge.label);
                rightSpan.style.fontSize = "0.7rem";
                li.appendChild(nameSpan);
                li.appendChild(rightSpan);
                list.appendChild(li);
            });
            card.appendChild(list);

            const filterBtn = el("button", "btn btn-secondary btn-sm", `Filter ${cat}`);
            filterBtn.type = "button";
            filterBtn.style.marginTop = "auto";
            filterBtn.addEventListener("click", () => {
                const catSelect = document.getElementById("canteenCatSelect");
                if (catSelect) {
                    catSelect.value = cat;
                    persistCanteenFilters();
                }
                document.getElementById("canteenMenuGrid")?.scrollIntoView({ behavior: "smooth", block: "start" });
            });
            card.appendChild(filterBtn);
            grid.appendChild(card);
        });

        if (!renderedAny) {
            panel.appendChild(el("div", "empty-state", "No canteen meal items configured yet."));
        } else {
            panel.appendChild(grid);
        }
    }

    document.getElementById("viewDailyMealScheduleBtn")?.addEventListener("click", () => {
        const panel = document.getElementById("canteenMealSchedulePanel");
        const btn = document.getElementById("viewDailyMealScheduleBtn");
        if (!panel || !btn) return;

        const willOpen = panel.hidden;
        panel.hidden = !willOpen;
        btn.setAttribute("aria-expanded", String(willOpen));
        btn.textContent = willOpen ? "Hide Daily Meal Schedule" : "View Daily Meal Schedule";
        if (willOpen) {
            renderDailyMealSchedulePanel();
            panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
    });

    document.getElementById("canteenSearchInput")?.addEventListener("input", loadCanteen);
    document.getElementById("canteenCatSelect")?.addEventListener("change", persistCanteenFilters);
    document.getElementById("canteenStatusSelect")?.addEventListener("change", persistCanteenFilters);
    document.getElementById("canteenDaySelect")?.addEventListener("change", persistCanteenFilters);

    document.getElementById("canteenInfoForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
            await apiRequest("/api/campus/canteen/info", {
                method: "PUT",
                body: JSON.stringify({
                    openingHours: document.getElementById("canOpenInput").value,
                    closingHours: document.getElementById("canCloseInput").value,
                    contactInfo: document.getElementById("canContactInput").value,
                    verificationStatus: "Verified"
                })
            });
            showToast("Canteen timings & contact info updated.");
            loadCanteen();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    document.getElementById("canteenAddItemForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const editId = document.getElementById("canItemEditId")?.value || "";
        const priceNum = Number(document.getElementById("canNewPrice").value);
        const avStatus = document.getElementById("canNewStatus")?.value || "Available";
        const cat = document.getElementById("canNewCat").value;
        const payload = {
            mealCategory: cat,
            availabilityStatus: avStatus,
            dayOfWeek: document.getElementById("canNewDay").value,
            itemName: document.getElementById("canNewName").value.trim(),
            priceAmount: priceNum,
            priceLabel: priceNum > 0 ? `Rs. ${priceNum}` : "Information not yet updated",
            servingSize: document.getElementById("canNewServing")?.value.trim() || "1 Serving",
            prepTime: document.getElementById("canNewPrep")?.value.trim() || "10 mins",
            ingredients: document.getElementById("canNewIngredients")?.value.trim() || "",
            imageUrl: document.getElementById("canNewImage")?.value.trim() || defaultImageForCategory(cat),
            description: document.getElementById("canNewDesc").value.trim(),
            isDailySpecial: document.getElementById("canNewSpecial").checked,
            isAvailable: avStatus === "Available",
            verificationStatus: priceNum > 0 ? "Verified" : "Information not yet updated"
        };
        try {
            if (editId) {
                await apiRequest(`/api/campus/canteen/items/${editId}`, {
                    method: "PATCH",
                    body: JSON.stringify(payload)
                });
                showToast("Canteen food item updated.");
            } else {
                await apiRequest("/api/campus/canteen/items", {
                    method: "POST",
                    body: JSON.stringify(payload)
                });
                showToast("Food item added to JNCT Canteen menu.");
            }
            resetCanteenItemForm();
            loadCanteen();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // ---------- WEEKLY CAMPUS TIMETABLE (FACULTY UPLOADED PER COURSE + BRANCH + SECTION) ----------

    function startEditTimetableEntry(entry) {
        const editIdEl = document.getElementById("ttEditId");
        if (!editIdEl) return;
        editIdEl.value = entry.id;
        const cEl = document.getElementById("ttNewCourse");
        const bEl = document.getElementById("ttNewBranch");
        const sEl = document.getElementById("ttNewSection");
        if (cEl && entry.course) cEl.value = entry.course;
        if (bEl && (entry.branch || entry.department)) bEl.value = entry.branch || entry.department;
        if (sEl && entry.section) sEl.value = entry.section;
        document.getElementById("ttNewDay").value = entry.day_of_week || selectedTtDay;
        document.getElementById("ttNewCat").value = entry.category || "Academic";
        document.getElementById("ttNewTitle").value = entry.title || "";
        document.getElementById("ttNewStart").value = entry.start_time === "Information not yet updated" ? "" : entry.start_time || "";
        document.getElementById("ttNewEnd").value = entry.end_time === "Information not yet updated" ? "" : entry.end_time || "";
        document.getElementById("ttNewSubject").value = entry.subject_name === "Information not yet updated" ? "" : entry.subject_name || "";
        document.getElementById("ttNewFaculty").value = entry.faculty_name === "Information not yet updated" ? "" : entry.faculty_name || "";
        document.getElementById("ttNewRoom").value = entry.room_code === "Information not yet updated" ? "" : entry.room_code || "";
        const submitBtn = document.getElementById("ttSubmitBtn");
        const cancelBtn = document.getElementById("ttCancelBtn");
        if (submitBtn) submitBtn.textContent = "Update Timetable Slot";
        if (cancelBtn) cancelBtn.hidden = false;
        document.getElementById("ttAddForm")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    function resetTimetableForm() {
        const editIdEl = document.getElementById("ttEditId");
        if (editIdEl) editIdEl.value = "";
        document.getElementById("ttAddForm")?.reset();
        const submitBtn = document.getElementById("ttSubmitBtn");
        const cancelBtn = document.getElementById("ttCancelBtn");
        if (submitBtn) submitBtn.textContent = "Add Timetable Slot";
        if (cancelBtn) cancelBtn.hidden = true;
    }

    document.getElementById("ttCancelBtn")?.addEventListener("click", resetTimetableForm);

    document.getElementById("ttSearchForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const course = document.getElementById("ttSearchCourse")?.value.trim() || "";
        const branch = document.getElementById("ttSearchBranch")?.value.trim() || "";
        const section = document.getElementById("ttSearchSection")?.value.trim() || "";
        if (!course || !branch || !section) {
            showToast("Please select Course, Branch, and Section.", "error");
            return;
        }
        ttSearchFilter = { course, branch, section };
        saveMemory({ timetableFilter: ttSearchFilter });
        loadTimetable();
    });

    document.getElementById("ttClearSearchBtn")?.addEventListener("click", () => {
        ttSearchFilter = { course: "", branch: "", section: "" };
        document.getElementById("ttSearchForm")?.reset();
        saveMemory({ timetableFilter: ttSearchFilter });
        loadTimetable();
    });

    async function loadTimetable() {
        syncInitialPreferencesFromMemory();
        try {
            const hasFullSelection = Boolean(ttSearchFilter.course && ttSearchFilter.branch && ttSearchFilter.section);
            const banner = document.getElementById("ttActiveClassBanner");
            if (banner) {
                banner.innerHTML = "";
                if (hasFullSelection) {
                    banner.appendChild(
                        el("span", "pill pill-emerald", `Viewing: ${ttSearchFilter.course} • ${ttSearchFilter.branch} • Section ${ttSearchFilter.section}`)
                    );
                } else {
                    banner.appendChild(el("span", "pill pill-amber", "Enter Course, Branch & Section above to view timetable"));
                }
            }

            const tabsBox = document.getElementById("ttDayTabs");
            if (tabsBox) {
                tabsBox.innerHTML = "";
                tabsBox.hidden = !hasFullSelection;
                if (hasFullSelection) {
                    DAYS_OF_WEEK.forEach((day) => {
                        const isToday = day === todayName;
                        const isActive = day === selectedTtDay;
                        const btn = el("button", `btn ${isActive ? "btn-primary" : "btn-ghost"} btn-sm`, `${day}${isToday ? " (Today)" : ""}`);
                        btn.addEventListener("click", () => {
                            selectedTtDay = day;
                            saveMemory({ timetableDay: day });
                            loadTimetable();
                        });
                        tabsBox.appendChild(btn);
                    });
                }
            }

            const container = document.getElementById("ttScheduleContainer");
            if (container) {
                container.innerHTML = "";
                if (!hasFullSelection) {
                    const promptBox = el("div", "card-3d");
                    promptBox.style.cssText = "padding:24px; text-align:center;";
                    promptBox.appendChild(el("h4", "", "Select Your Course, Branch & Section"));
                    const p = el(
                        "p",
                        "",
                        "No timetable is shown until you select your Course, Branch, and Section above. Each class schedule is uploaded separately by JNCT faculty."
                    );
                    p.style.cssText = "font-size:0.86rem; color:var(--text-secondary); margin-top:6px;";
                    promptBox.appendChild(p);
                    container.appendChild(promptBox);
                } else {
                    const params = new URLSearchParams({
                        day: selectedTtDay,
                        course: ttSearchFilter.course,
                        branch: ttSearchFilter.branch,
                        section: ttSearchFilter.section
                    });
                    const data = await apiRequest(`/api/campus/timetable?${params.toString()}`);
                    const entries = data.entries || [];

                    if (!entries.length) {
                        const emptyBox = el("div", "card-3d");
                        emptyBox.style.cssText = "padding:24px; text-align:center;";
                        emptyBox.appendChild(
                            el("h4", "", `No Timetable Uploaded Yet for ${ttSearchFilter.course} • ${ttSearchFilter.branch} • Section ${ttSearchFilter.section} (${selectedTtDay})`)
                        );
                        const p = el(
                            "p",
                            "",
                            "Faculty have not added classes for this day and section yet. Once uploaded by faculty, it will appear here automatically."
                        );
                        p.style.cssText = "font-size:0.86rem; color:var(--text-secondary); margin-top:6px;";
                        emptyBox.appendChild(p);
                        container.appendChild(emptyBox);
                    } else {
                        const categories = ["Academic", "Breakfast", "Lunch", "Evening", "Dinner"];
                        categories.forEach((cat) => {
                            const items = entries.filter((e) => e.category === cat);
                            if (!items.length) return;
                            const meta = CATEGORY_META[cat];
                            const sec = el("div", "card-3d");
                            sec.style.cssText = "padding:16px; margin-bottom:12px;";
                            const head = el("div", "");
                            head.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;";
                            head.appendChild(el("h4", "", meta.label));
                            head.appendChild(el("span", `pill ${meta.pill}`, `${items.length} slot(s)`));
                            sec.appendChild(head);

                            const list = el("div", "");
                            list.style.cssText = "display:flex; flex-direction:column; gap:8px;";
                            items.forEach((entry) => {
                                const row = el("div", "");
                                row.style.cssText = "padding:11px 13px; border-radius:10px; background:var(--surface-soft); border:1px solid var(--border-soft);";
                                const top = el("div", "");
                                top.style.cssText = "display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;";
                                top.appendChild(el("strong", "", `${entry.title} (${entry.start_time} – ${entry.end_time})`)).style.fontSize = "0.88rem";
                                top.appendChild(el("span", "pill pill-sky", `${entry.course} • ${entry.branch} • Sec ${entry.section}`));
                                row.appendChild(top);

                                const metaLine = el(
                                    "div",
                                    "",
                                    `Subject: ${entry.subject_name} • Faculty: ${entry.faculty_name} • Room: ${entry.room_code}`
                                );
                                metaLine.style.cssText = "font-size:0.8rem; color:var(--text-secondary);";
                                row.appendChild(metaLine);

                                if (isStaff()) {
                                    const adm = el("div", "");
                                    adm.style.cssText = "display:flex; gap:6px; margin-top:8px; flex-wrap:wrap;";
                                    const editBtn = el("button", "btn btn-secondary btn-sm", "Edit Slot");
                                    editBtn.addEventListener("click", () => startEditTimetableEntry(entry));
                                    adm.appendChild(editBtn);

                                    const del = el("button", "btn btn-danger btn-sm", "Delete");
                                    del.addEventListener("click", async () => {
                                        del.disabled = true;
                                        try {
                                            await apiRequest(`/api/campus/timetable/${entry.id}`, { method: "DELETE" });
                                            showToast("Timetable slot removed.");
                                            loadTimetable();
                                        } catch (err) {
                                            showToast(err.message, "error");
                                            del.disabled = false;
                                        }
                                    });
                                    adm.appendChild(del);
                                    row.appendChild(adm);
                                }
                                list.appendChild(row);
                            });
                            sec.appendChild(list);
                            container.appendChild(sec);
                        });
                    }
                }
            }

            const ttAdminPanel = document.getElementById("timetableAdminPanel");
            if (ttAdminPanel) ttAdminPanel.hidden = !isStaff();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("ttAddForm")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const editId = document.getElementById("ttEditId")?.value || "";
        const payload = {
            course: document.getElementById("ttNewCourse").value,
            branch: document.getElementById("ttNewBranch").value,
            section: document.getElementById("ttNewSection").value,
            dayOfWeek: document.getElementById("ttNewDay").value,
            category: document.getElementById("ttNewCat").value,
            startTime: document.getElementById("ttNewStart").value.trim(),
            endTime: document.getElementById("ttNewEnd").value.trim(),
            title: document.getElementById("ttNewTitle").value.trim(),
            subjectName: document.getElementById("ttNewSubject").value.trim() || "Information not yet updated",
            facultyName: document.getElementById("ttNewFaculty").value.trim() || "Information not yet updated",
            roomCode: document.getElementById("ttNewRoom").value.trim() || "Information not yet updated",
            verificationStatus: "Verified"
        };
        try {
            if (editId) {
                await apiRequest(`/api/campus/timetable/${editId}`, {
                    method: "PUT",
                    body: JSON.stringify(payload)
                });
                showToast("Weekly timetable slot updated.");
            } else {
                const res = await apiRequest("/api/campus/timetable", {
                    method: "POST",
                    body: JSON.stringify(payload)
                });
                showToast(res.message || "Added entry to Weekly Campus Timetable.");
            }
            // Switch active view to the newly uploaded Course/Branch/Section so faculty immediately sees it
            ttSearchFilter = { course: payload.course, branch: payload.branch, section: payload.section };
            const sc = document.getElementById("ttSearchCourse");
            const sb = document.getElementById("ttSearchBranch");
            const ss = document.getElementById("ttSearchSection");
            if (sc) sc.value = payload.course;
            if (sb) sb.value = payload.branch;
            if (ss) ss.value = payload.section;
            selectedTtDay = payload.dayOfWeek;
            saveMemory({ timetableDay: selectedTtDay, timetableFilter: ttSearchFilter });
            resetTimetableForm();
            loadTimetable();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    return {
        loadCanteen,
        loadTimetable
    };
}
