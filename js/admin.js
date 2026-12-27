// js/admin.js — Mohamed Base Admin Panel

const DEFAULT_ADMIN_PASSWORD = '6543';

const Admin = {
    orders: [],
    filteredOrders: [],
    deleteTargetId: null,
    changePwdStep: 'old', // 'old', 'new', 'confirm'
    newPassword: '',

    // ===== PASSWORD =====
    getPassword() {
        return localStorage.getItem('crispi_admin_password') || DEFAULT_ADMIN_PASSWORD;
    },

    setPassword(pwd) {
        localStorage.setItem('crispi_admin_password', pwd);
    },

    // ===== INIT =====
    init() {
        this.bindLogin();
    },

    bindLogin() {
        const numpad = document.getElementById('loginNumpad');
        const input = document.getElementById('loginCode');
        const btn = document.getElementById('loginBtn');

        numpad.addEventListener('click', (e) => {
            const b = e.target.closest('.numpad-btn');
            if (!b) return;
            const val = b.dataset.val;
            if (val === 'del') input.value = input.value.slice(0, -1);
            else if (val === 'C') input.value = '';
            else input.value += val;
            document.getElementById('loginError').style.display = 'none';
        });

        btn.addEventListener('click', () => this.tryLogin());

        // Enter key
        document.addEventListener('keydown', (e) => {
            if (document.getElementById('loginScreen').style.display !== 'none' &&
                document.getElementById('loginScreen').offsetParent !== null) {
                if (e.key === 'Enter') this.tryLogin();
            }
        });
    },

    tryLogin() {
        const input = document.getElementById('loginCode');
        if (input.value === this.getPassword()) {
            document.getElementById('loginScreen').style.display = 'none';
            document.getElementById('adminPanel').style.display = '';
            this.loadPanel();
        } else {
            document.getElementById('loginError').style.display = '';
            input.value = '';
        }
    },

    // ===== LOAD PANEL =====
    async loadPanel() {
        // Initialize Supabase + sync (same as main app)
        await Storage.initSupabase();
        if (Storage.isOnline()) {
            await Storage.syncFromSupabase();
        }

        this.loadOrders();
        this.filteredOrders = [...this.orders];
        this.renderStats();
        this.renderTable();
        if (!this._eventsBound) {
            this.bindEvents();
            this._eventsBound = true;
        }
    },

    loadOrders() {
        const all = JSON.parse(localStorage.getItem('crispi_orders') || '[]');
        // Filter out deleted orders from display
        this.orders = all.filter(o => !o.deleted);
        this.orders.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    },

    // ===== EVENTS =====
    bindEvents() {
        // Close modal buttons
        document.querySelectorAll('[data-close]').forEach(btn => {
            btn.addEventListener('click', () => this.closeModal(btn.dataset.close));
        });

        // Close modal on overlay click
        document.querySelectorAll('.modal-overlay').forEach(overlay => {
            overlay.addEventListener('click', (e) => {
                if (e.target === overlay) this.closeModal(overlay.id);
            });
        });

        // Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                document.querySelectorAll('.modal-overlay.active').forEach(m => this.closeModal(m.id));
            }
        });

        // Table actions (delegated)
        document.getElementById('ordersTableBody').addEventListener('click', (e) => {
            const deleteBtn = e.target.closest('.btn-delete');
            const printBtn = e.target.closest('.btn-print');
            if (deleteBtn) this.promptDelete(deleteBtn.dataset.orderId);
            if (printBtn) this.printReceipt(printBtn.dataset.orderId);
        });

        // Delete modal
        this.bindNumpad('deleteNumpad', 'deletePassword');
        document.getElementById('deleteConfirm').addEventListener('click', () => this.confirmDelete());
        document.getElementById('deleteCancel').addEventListener('click', () => this.closeModal('deleteModal'));

        // Change password
        document.getElementById('btnChangePassword').addEventListener('click', () => this.openChangePassword());
        this.bindNumpad('changePwdNumpad', 'changePwdInput');
        document.getElementById('changePwdConfirm').addEventListener('click', () => this.handleChangePwd());
        document.getElementById('changePwdCancel').addEventListener('click', () => this.closeModal('changePasswordModal'));

        // Logout
        document.getElementById('btnLogout').addEventListener('click', () => {
            document.getElementById('adminPanel').style.display = 'none';
            document.getElementById('loginScreen').style.display = '';
            document.getElementById('loginCode').value = '';
        });

        // Filters
        document.getElementById('filterDate').addEventListener('change', (e) => {
            this.filterByDate(e.target.value);
        });

        document.getElementById('btnFilterToday').addEventListener('click', () => {
            const businessDay = Storage.getBusinessDateStr();
            document.getElementById('filterDate').value = businessDay;
            this.filterByDate(businessDay);
        });

        document.getElementById('btnFilterHier').addEventListener('click', () => {
            const yesterday = this.getYesterdayStr();
            document.getElementById('filterDate').value = yesterday;
            this.filterByDate(yesterday);
        });

        document.getElementById('btnFilterAll').addEventListener('click', () => {
            document.getElementById('filterDate').value = '';
            document.getElementById('searchInput').value = '';
            this.filteredOrders = [...this.orders];
            this.renderTable();
        });

        document.getElementById('searchInput').addEventListener('input', (e) => {
            this.filterBySearch(e.target.value);
        });

        // Daily report
        document.getElementById('btnReportToday').addEventListener('click', () => {
            const businessDay = Storage.getBusinessDateStr();
            document.getElementById('reportDate').value = businessDay;
        });

        document.getElementById('btnReportHier').addEventListener('click', () => {
            document.getElementById('reportDate').value = this.getYesterdayStr();
        });

        // One-click: set date + immediately print
        document.getElementById('btnCaisseToday').addEventListener('click', () => {
            // Uses EXACTLY the same orders as the CA display on the main screen
            this.printTodayReport();
        });

        document.getElementById('btnCaisseHier').addEventListener('click', () => {
            document.getElementById('reportDate').value = this.getYesterdayStr();
            this.printDailyReport();
        });

        document.getElementById('btnPrintDailyReport').addEventListener('click', () => {
            this.printDailyReport();
        });
    },

    bindNumpad(numpadId, inputId) {
        document.getElementById(numpadId).addEventListener('click', (e) => {
            const btn = e.target.closest('.numpad-btn');
            if (!btn) return;
            const val = btn.dataset.val;
            const input = document.getElementById(inputId);
            if (val === 'del') input.value = input.value.slice(0, -1);
            else if (val === 'C') input.value = '';
            else input.value += val;
        });
    },

    // ===== STATS =====
    renderStats() {
        const businessDay = Storage.getBusinessDateStr();
        const todayOrders = Storage.getOrdersForBusinessDay(businessDay);
        const revenue = Storage.sumOrders(todayOrders);
        const todayCount = todayOrders.length;

        document.getElementById('totalOrders').textContent = this.orders.length;
        document.getElementById('todayOrders').textContent = todayCount;
        document.getElementById('totalRevenue').textContent = revenue.toLocaleString('fr-FR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + ' DH';

        // Count deleted orders for the current business day
        const deletedToday = Storage.getDeletedOrdersForBusinessDay(businessDay).length;
        document.getElementById('deletedOrders').textContent = deletedToday;

        // Top bar
        document.getElementById('chiffreAffaires').textContent = revenue.toLocaleString('fr-FR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }) + ' DH';
    },

    // ===== FILTERS =====
    filterByDate(dateStr) {
        if (!dateStr) {
            this.filteredOrders = [...this.orders];
        } else {
            // Match by 07:00 → 06:59 business day (same logic as CA display and reports)
            this.filteredOrders = this.orders.filter(o => {
                if (!o.timestamp) return false;
                return Storage.getBusinessDateStr(o.timestamp) === dateStr;
            });
        }
        this.renderTable();
    },

    // Get local date string YYYY-MM-DD
    _localDateStr(date) {
        return Storage._localDateStr(date);
    },

    filterBySearch(query) {
        const q = query.toLowerCase().trim();
        if (!q) {
            const dateVal = document.getElementById('filterDate').value;
            this.filterByDate(dateVal);
            return;
        }

        const dateFilter = document.getElementById('filterDate').value;
        const base = dateFilter
            ? this.orders.filter(o => o.timestamp && Storage.getBusinessDateStr(o.timestamp) === dateFilter)
            : this.orders;

        this.filteredOrders = base.filter(o => {
            const numStr = '#' + String(o.orderNumber).padStart(4, '0');
            if (numStr.includes(q)) return true;
            if (o.items && o.items.some(item => item.name.toLowerCase().includes(q))) return true;
            if (String(o.total).includes(q)) return true;
            if (o.serverName && o.serverName.toLowerCase().includes(q)) return true;
            if (o.tableNumber && String(o.tableNumber).includes(q)) return true;
            return false;
        });

        this.renderTable();
    },

    // ===== TABLE =====
    renderTable() {
        const tbody = document.getElementById('ordersTableBody');
        const emptyMsg = document.getElementById('adminEmpty');

        if (this.filteredOrders.length === 0) {
            tbody.innerHTML = '';
            emptyMsg.style.display = '';
            return;
        }

        emptyMsg.style.display = 'none';

        tbody.innerHTML = this.filteredOrders.map(order => {
            const date = new Date(order.timestamp);
            const dateStr = date.toLocaleDateString('fr-FR', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });
            const timeStr = date.toLocaleTimeString('fr-FR', {
                hour: '2-digit', minute: '2-digit'
            });

            const itemsSummary = (order.items || []).map(item =>
                `<span>${item.quantity}x ${item.name}${item.note ? ` <em style="color:var(--accent);font-size:11px">(${item.note})</em>` : ''}</span>`
            ).join(' ');

            const serverName = order.serverName || '-';
            const tableNum = order.tableNumber ? `T${order.tableNumber}` : '-';

            return `
                <tr>
                    <td class="order-num">#${String(order.orderNumber).padStart(4, '0')}</td>
                    <td class="order-date">${dateStr}<br>${timeStr}</td>
                    <td class="order-server-cell">${serverName}</td>
                    <td class="order-table-cell">${tableNum}</td>
                    <td class="order-items-summary">${itemsSummary}</td>
                    <td class="order-total-cell">${(Number(order.total) || 0).toFixed(2)} DH</td>
                    <td class="actions-cell">
                        <button class="btn-action btn-print" data-order-id="${order.id}" title="Imprimer">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="6 9 6 2 18 2 18 9"/>
                                <path d="M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2"/>
                                <rect x="6" y="14" width="12" height="8"/>
                            </svg>
                        </button>
                        <button class="btn-action btn-delete" data-order-id="${order.id}" title="Supprimer">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2"/>
                                <line x1="10" y1="11" x2="10" y2="17"/>
                                <line x1="14" y1="11" x2="14" y2="17"/>
                            </svg>
                        </button>
                    </td>
                </tr>
            `;
        }).join('');
    },

    // ===== DELETE =====
    promptDelete(orderId) {
        this.deleteTargetId = orderId;
        document.getElementById('deletePassword').value = '';
        document.getElementById('deleteError').style.display = 'none';
        this.openModal('deleteModal');
    },

    confirmDelete() {
        const password = document.getElementById('deletePassword').value;
        if (password !== this.getPassword()) {
            document.getElementById('deleteError').style.display = '';
            document.getElementById('deletePassword').value = '';
            return;
        }

        const order = this.orders.find(o => o.id === this.deleteTargetId);
        if (!order) return;

        // Soft-delete in Supabase
        Storage.softDeleteOrder(order.id);

        // Mark as deleted in the FULL orders array (not just visible ones)
        const allOrders = JSON.parse(localStorage.getItem('crispi_orders') || '[]');
        const target = allOrders.find(o => o.id === this.deleteTargetId);
        if (target) {
            target.deleted = true;
            target.deletedAt = new Date().toISOString();
        }
        localStorage.setItem('crispi_orders', JSON.stringify(allOrders));

        // Recompute & sync cached revenue after deletion (deleted orders are excluded consistently)
        const updatedRevenue = Storage.getRevenue();
        Storage._set('crispi_revenue', updatedRevenue);
        Storage._syncRevenueToSupabase(updatedRevenue);

        // Track cumulative deleted count
        const deletedCount = parseInt(localStorage.getItem('crispi_deleted_count') || '0');
        localStorage.setItem('crispi_deleted_count', String(deletedCount + 1));

        // Remove from visible lists
        this.orders = this.orders.filter(o => o.id !== this.deleteTargetId);
        this.filteredOrders = this.filteredOrders.filter(o => o.id !== this.deleteTargetId);
        this.closeModal('deleteModal');
        this.deleteTargetId = null;
        this.renderStats();
        this.renderTable();
        this.showToast('Commande supprimee');
    },

    // ===== CHANGE PASSWORD =====
    openChangePassword() {
        this.changePwdStep = 'old';
        this.newPassword = '';
        document.getElementById('changePwdInput').value = '';
        document.getElementById('changePwdError').style.display = 'none';
        document.getElementById('changePwdLabel').textContent = 'Ancien mot de passe';
        this.openModal('changePasswordModal');
    },

    handleChangePwd() {
        const input = document.getElementById('changePwdInput');
        const error = document.getElementById('changePwdError');
        const label = document.getElementById('changePwdLabel');

        if (this.changePwdStep === 'old') {
            // Verify old password
            if (input.value !== this.getPassword()) {
                error.textContent = 'Mot de passe incorrect';
                error.style.display = '';
                input.value = '';
                return;
            }
            // Move to new password step
            this.changePwdStep = 'new';
            input.value = '';
            error.style.display = 'none';
            label.textContent = 'Nouveau mot de passe';
        } else if (this.changePwdStep === 'new') {
            if (input.value.length < 4) {
                error.textContent = 'Minimum 4 chiffres';
                error.style.display = '';
                return;
            }
            // Move to confirm step
            this.newPassword = input.value;
            this.changePwdStep = 'confirm';
            input.value = '';
            error.style.display = 'none';
            label.textContent = 'Confirmer le nouveau mot de passe';
        } else if (this.changePwdStep === 'confirm') {
            if (input.value !== this.newPassword) {
                error.textContent = 'Les mots de passe ne correspondent pas';
                error.style.display = '';
                input.value = '';
                return;
            }
            // Save new password
            this.setPassword(this.newPassword);
            this.closeModal('changePasswordModal');
            this.showToast('Mot de passe change avec succes');
        }
    },

    // ===== PRINT RECEIPT =====
    printReceipt(orderId) {
        const order = this.orders.find(o => o.id === orderId);
        if (!order) return;

        const date = new Date(order.timestamp);
        const dateStr = date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const timeStr = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        const kitchenRows = order.items.map(item => {
            const qty = Number(item.quantity) || 0;
            const unitPrice = Number(item.price) || 0;
            return `
            <tr>
                <td class="item-qty">${qty}x</td>
                <td class="item-name"><strong>${item.name}</strong>${item.note ? `<br><span class="kitchen-note">** ${item.note} **</span>` : ''}</td>
                <td class="item-price">${(qty * unitPrice).toFixed(2)}</td>
            </tr>`;
        }).join('');

        const clientRows = order.items.map(item => {
            const qty = Number(item.quantity) || 0;
            const unitPrice = Number(item.price) || 0;
            return `
            <tr>
                <td class="item-qty">${qty}x</td>
                <td class="item-name">${item.name}${item.note ? `<br><small class="item-note">${item.note}</small>` : ''}</td>
                <td class="item-price">${(qty * unitPrice).toFixed(2)}</td>
            </tr>`;
        }).join('');

        const total = Number(order.total) || 0;
        const typeLine = order.orderType ? `<br><strong style="font-size:13px">${order.orderType.toUpperCase()}</strong>` : '';
        const serverLine = order.serverName ? `<br>Serveur: ${order.serverName}` : '';
        const tableLine = order.tableNumber ? `<br>Table: ${order.tableNumber}` : '';
        const clientServerLine = order.serverName ? `<br>Serveur: ${order.serverName}` : '';
        const clientTableLine = order.tableNumber ? ` | Table: ${order.tableNumber}` : '';

        document.getElementById('receipt').innerHTML = `
            <div class="receipt-header">
                <h2>-- CUISINE --</h2>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-info" style="text-align:center">
                <strong style="font-size:14px">Commande #${String(order.orderNumber).padStart(4, '0')}</strong>${typeLine}<br>${timeStr}${serverLine}${tableLine}
            </div>
            <hr class="receipt-separator">
            <table class="receipt-items">
                <thead>
                    <tr>
                        <th class="col-qty">Qte</th>
                        <th class="col-name">Article</th>
                        <th class="col-price">Prix</th>
                    </tr>
                </thead>
                <tbody>${kitchenRows}</tbody>
            </table>
            <div class="receipt-total">
                <span>TOTAL:</span>
                <span>${total.toFixed(2)} DH</span>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-cut"></div>
            <div class="receipt-header">
                <img src="img/logo-almarsa-ticket.png" alt="Al Marsa" class="receipt-logo">
                <h2>CRISPI</h2>
                <p>Restaurant &amp; Poissons Al Marsa</p>
                <p>Tel: 06 04 08 49 17</p>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-info">
                <strong>Commande #${String(order.orderNumber).padStart(4, '0')}</strong>${typeLine}<br>Date: ${dateStr} ${timeStr}${clientServerLine}${clientTableLine}
            </div>
            <hr class="receipt-separator">
            <table class="receipt-items">
                <thead>
                    <tr>
                        <th class="col-qty">Qte</th>
                        <th class="col-name">Article</th>
                        <th class="col-price">Prix</th>
                    </tr>
                </thead>
                <tbody>${clientRows}</tbody>
            </table>
            <div class="receipt-total">
                <span>TOTAL:</span>
                <span>${total.toFixed(2)} DH</span>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-footer">
                <p><strong>Merci et bon appetit!</strong></p>
                <p>A bientot chez Crispi - Al Marsa</p>
            </div>
        `;

        setTimeout(() => window.print(), 200);
    },

    // ===== PRINT TODAY REPORT (current 07:00 → 06:59 business day — matches CA display) =====
    printTodayReport() {
        const businessDay = Storage.getBusinessDateStr();
        const todayOrders = Storage.getOrdersForBusinessDay(businessDay);
        const deletedOrders = Storage.getDeletedOrdersForBusinessDay(businessDay);
        const dayTotal = Storage.sumOrders(todayOrders);

        const d = new Date(businessDay + 'T12:00:00');
        const dateStr = d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

        this._buildAndPrintReport(todayOrders, dayTotal, dateStr, deletedOrders);
    },

    // ===== PRINT DAILY REPORT (07:00 → 06:59 business day for any selected date) =====
    printDailyReport() {
        const reportDate = document.getElementById('reportDate').value;
        if (!reportDate) {
            this.showToast('Selectionnez une date');
            return;
        }

        // Exact same 07:00 → 06:59 business day rule as CA display and Caisse Aujourd'hui
        const dayOrders = Storage.getOrdersForBusinessDay(reportDate);
        const deletedOrders = Storage.getDeletedOrdersForBusinessDay(reportDate);
        const dayTotal = Storage.sumOrders(dayOrders);

        const d = new Date(reportDate + 'T12:00:00');
        const dateStr = d.toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' });

        this._buildAndPrintReport(dayOrders, dayTotal, dateStr, deletedOrders);
    },

    // ===== SHARED REPORT BUILDER =====
    _buildAndPrintReport(dayOrders, dayTotal, dateStr, deletedOrders = []) {
        // Revenue by server
        const byServer = {};
        dayOrders.forEach(o => {
            const s = o.serverName || 'Non assigne';
            if (!byServer[s]) byServer[s] = { total: 0, count: 0 };
            byServer[s].total = Storage.roundMoney(byServer[s].total + (Number(o.total) || 0));
            byServer[s].count++;
        });

        const serverRows = Object.entries(byServer).map(([name, data]) =>
            `<tr><td class="item-name">${name}</td><td style="width:10mm;text-align:center">${data.count}</td><td class="item-price">${data.total.toFixed(2)}</td></tr>`
        ).join('');

        // Revenue by order type
        const byType = {};
        dayOrders.forEach(o => {
            const t = o.orderType || 'Non defini';
            if (!byType[t]) byType[t] = { total: 0, count: 0 };
            byType[t].total = Storage.roundMoney(byType[t].total + (Number(o.total) || 0));
            byType[t].count++;
        });

        const typeRows = Object.entries(byType).map(([type, data]) =>
            `<tr><td class="item-name">${type}</td><td style="width:10mm;text-align:center">${data.count}</td><td class="item-price">${data.total.toFixed(2)}</td></tr>`
        ).join('');

        // Deleted orders summary (shown separately, NOT included in CA)
        const deletedTotal = Storage.sumOrders(deletedOrders);
        const deletedSection = deletedOrders.length > 0 ? `
            <div style="text-align:center;margin:2mm 0;font-size:10.5px;">
                <strong>ANNULEES (hors CA):</strong> ${deletedOrders.length} cmd (${deletedTotal.toFixed(2)} DH)
            </div>
            <hr class="receipt-separator">
        ` : '';

        // All products — start with every menu item at 0
        const allProducts = Storage.getProducts();
        const productMap = {};
        for (const p of allProducts) {
            productMap[p.name] = { qty: 0, total: 0, category: p.category, position: p.position || 0 };
        }
        dayOrders.forEach(o => {
            (o.items || []).forEach(item => {
                const qty = Number(item.quantity) || 0;
                const price = Number(item.price) || 0;
                if (!productMap[item.name]) productMap[item.name] = { qty: 0, total: 0, category: 'other', position: 999 };
                productMap[item.name].qty += qty;
                productMap[item.name].total = Storage.roundMoney(productMap[item.name].total + qty * price);
            });
        });

        // Group by category
        const catOrder = CATEGORIES.map(c => c.id);
        const catNames = {};
        CATEGORIES.forEach(c => { catNames[c.id] = c.name; });
        const sortedProducts = Object.entries(productMap).sort((a, b) => {
            const ci = catOrder.indexOf(a[1].category) - catOrder.indexOf(b[1].category);
            if (ci !== 0) return ci;
            return a[1].position - b[1].position;
        });

        let productRows = '';
        let currentCat = null;
        for (const [name, data] of sortedProducts) {
            if (data.category !== currentCat) {
                currentCat = data.category;
                productRows += `<tr><td colspan="3" style="font-weight:bold;padding-top:3mm;font-size:10px;text-transform:uppercase;color:#000;">${catNames[currentCat] || currentCat}</td></tr>`;
            }
            const qtyText = data.qty === 0 ? '0' : data.qty + 'x';
            const dimStyle = data.qty === 0 ? ' style="color:#000;"' : '';
            productRows += `<tr${dimStyle}><td class="item-qty">${qtyText}</td><td class="item-name">${name}</td><td class="item-price">${data.total.toFixed(2)}</td></tr>`;
        }

        // Build receipt
        document.getElementById('receipt').innerHTML = `
            <div class="receipt-header">
                <img src="img/logo-almarsa-ticket.png" alt="Al Marsa" class="receipt-logo receipt-logo-sm">
                <h2>CRISPI</h2>
                <p>RAPPORT JOURNALIER (DH)</p>
            </div>
            <hr class="receipt-separator">
            <div style="text-align:center;margin:3mm 0;">
                <strong style="font-size:13px;">${dateStr}</strong>
                <div style="font-size:10px;color:#000;margin-top:1mm;">Journee: 07h00 &rarr; 06h59</div>
            </div>
            <hr class="receipt-separator">

            <div style="text-align:center;margin:4mm 0;">
                <div style="font-size:10px;color:#000;">CHIFFRE D'AFFAIRES</div>
                <div style="font-size:22px;font-weight:bold;margin:2mm 0;">${dayTotal.toFixed(2)} DH</div>
                <div style="font-size:11px;">${dayOrders.length} commande${dayOrders.length > 1 ? 's' : ''}</div>
            </div>
            <hr class="receipt-separator">

            ${deletedSection}

            ${serverRows ? `
            <div style="margin:2mm 0;font-size:10.5px;">
                <strong>PAR SERVEUR:</strong>
                <table class="receipt-items" style="margin-top:1mm;">
                    <thead><tr><th class="col-name">Nom</th><th style="width:10mm;text-align:center">Cmd</th><th class="col-price">Total</th></tr></thead>
                    <tbody>${serverRows}</tbody>
                </table>
            </div>
            <hr class="receipt-separator">
            ` : ''}

            ${typeRows ? `
            <div style="margin:2mm 0;font-size:10.5px;">
                <strong>PAR TYPE:</strong>
                <table class="receipt-items" style="margin-top:1mm;">
                    <thead><tr><th class="col-name">Type</th><th style="width:10mm;text-align:center">Cmd</th><th class="col-price">Total</th></tr></thead>
                    <tbody>${typeRows}</tbody>
                </table>
            </div>
            <hr class="receipt-separator">
            ` : ''}

            <div style="margin:2mm 0;font-size:10.5px;">
                <strong>TOUS LES PRODUITS:</strong>
                <table class="receipt-items" style="margin-top:1mm;">
                    <thead><tr><th class="col-qty">Qte</th><th class="col-name">Produit</th><th class="col-price">Total</th></tr></thead>
                    <tbody>${productRows}</tbody>
                </table>
            </div>
            <hr class="receipt-separator">

            <div style="text-align:center;margin:3mm 0;font-size:10px;color:#000;">
                Imprime le ${new Date().toLocaleDateString('fr-FR')} a ${new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
            </div>
        `;

        setTimeout(() => window.print(), 300);
    },

    // ===== UTILITIES =====
    // Returns the previous business day as YYYY-MM-DD (07:00 → 06:59)
    getYesterdayStr() {
        const current = Storage.getBusinessDateStr();
        const d = new Date(current + 'T12:00:00');
        d.setDate(d.getDate() - 1);
        return this._localDateStr(d);
    },

    openModal(id) {
        document.getElementById(id).classList.add('active');
    },

    closeModal(id) {
        document.getElementById(id).classList.remove('active');
    },

    showToast(message) {
        const toast = document.getElementById('toast');
        document.getElementById('toastMessage').textContent = message;
        toast.classList.add('show');
        setTimeout(() => toast.classList.remove('show'), 2500);
    }
};

// Start
document.addEventListener('DOMContentLoaded', () => Admin.init());
