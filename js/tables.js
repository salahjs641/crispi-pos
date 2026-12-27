// js/tables.js — Table management: landing screen, open tabs, cuisine print, pay

const Tables = {
    _data: {},

    init() {
        this._data = JSON.parse(localStorage.getItem('crispi_tables') || '{}');
        this._ensureAllTablesSynced();
        this.rolloverPreviousDayTables({ silentUI: true });
        this.buildLandingGrid();
        this.bindEvents();
    },

    // Ensure every open table has a linked live order in crispi_orders (so CA counts it even if Payer is never clicked)
    _ensureAllTablesSynced() {
        let changed = false;
        const existingOrders = Storage._get('crispi_orders') || [];
        const orderMap = new Map(existingOrders.map(o => [o.id, o]));

        for (const key of Object.keys(this._data)) {
            const table = this._data[key];
            if (!table || !Array.isArray(table.items) || table.items.length === 0) continue;

            if (!table.openedAt) {
                table.openedAt = new Date().toISOString();
                changed = true;
            }
            if (!table.orderId) {
                table.orderId = 'order-table-' + Date.now() + '-' + key;
                changed = true;
            }
            if (!table.orderNumber) {
                table.orderNumber = Storage.getOrderNumber();
                Storage.incrementOrderNumber();
                changed = true;
            }

            // Only create/sync if order doesn't exist yet (never resurrect a manually deleted order)
            if (!orderMap.has(table.orderId)) {
                this._syncTableOrder(key, { silentUI: true });
            }
        }

        if (changed) {
            this.save();
            if (typeof Orders !== 'undefined' && Orders.updateOrderNumber) {
                Orders.updateOrderNumber();
            }
        }
    },

    // Free tables left open from previous business days while KEEPING their orders intact in crispi_orders
    rolloverPreviousDayTables(options) {
        const currentDay = Storage.getBusinessDateStr();
        let rolled = 0;

        for (const key of Object.keys(this._data)) {
            const table = this._data[key];
            if (!table || !table.openedAt) continue;
            const tableDay = Storage.getBusinessDateStr(table.openedAt);
            if (tableDay && tableDay < currentDay) {
                // Make sure its order is safely saved on that previous business day before freeing the table
                if (table.orderId) {
                    const existing = (Storage._get('crispi_orders') || []).find(o => o && o.id === table.orderId);
                    if (!existing && Array.isArray(table.items) && table.items.length > 0) {
                        this._syncTableOrder(key, { silentUI: true });
                    }
                }
                const num = parseInt(key);
                delete this._data[key];
                if (this._editingTable === num) this._editingTable = null;
                if (this._expandedTable === num) this._expandedTable = null;
                rolled++;
            }
        }

        if (rolled > 0) {
            this.save();
            if (!(options && options.silentUI)) {
                this.refreshLanding();
                if (document.getElementById('tablesFullscreen') &&
                    document.getElementById('tablesFullscreen').style.display !== 'none') {
                    this.renderOccupiedTables();
                }
            }
            console.log(`Rolled over ${rolled} previous-day open table(s) — orders kept in CA`);
        }
        return rolled;
    },

    _buildTableOrder(tableNum, overrides) {
        const key = String(tableNum);
        const table = this._data[key];
        if (!table) return null;

        const items = (table.items || []).map(i => {
            const qty = Number(i.quantity) || 0;
            const price = Number(i.price) || 0;
            return {
                product_id: i.product_id,
                name: i.name,
                quantity: qty,
                price: price,
                line_total: Storage.roundMoney(qty * price),
                note: i.note || ''
            };
        });
        const total = Storage.roundMoney(items.reduce((sum, i) => sum + i.line_total, 0));

        return {
            id: table.orderId,
            orderNumber: table.orderNumber,
            items,
            total,
            orderType: 'Sur place',
            serverName: table.serverName || '',
            tableNumber: key,
            timestamp: table.openedAt || new Date().toISOString(),
            ...(overrides || {})
        };
    },

    _syncTableOrder(tableNum, options) {
        const key = String(tableNum);
        const table = this._data[key];
        if (!table || !table.orderId) return null;

        const order = this._buildTableOrder(key, { unpaid: true });
        if (!order) return null;

        const saved = Storage.upsertOrder(order);
        const newRevenue = Storage.addRevenue();
        if (!(options && options.silentUI) && typeof App !== 'undefined' && App.updateRevenue) {
            App.updateRevenue(newRevenue);
        }
        return saved;
    },

    save() {
        localStorage.setItem('crispi_tables', JSON.stringify(this._data));
    },

    getTable(num) {
        return this._data[String(num)] || null;
    },

    getOccupiedTables() {
        return Object.keys(this._data)
            .map(num => ({ num: parseInt(num), ...this._data[num] }))
            .sort((a, b) => a.num - b.num);
    },

    addItemsToTable(tableNum, items, serverName) {
        const key = String(tableNum);
        const currentDay = Storage.getBusinessDateStr();

        // If a table is still lingering from a previous business day, keep its old order on that day and open a fresh one for today
        if (this._data[key] && this._data[key].openedAt &&
            Storage.getBusinessDateStr(this._data[key].openedAt) < currentDay) {
            this.rolloverPreviousDayTables({ silentUI: true });
        }

        if (!this._data[key]) {
            const orderNumber = Storage.getOrderNumber();
            Storage.incrementOrderNumber();
            this._data[key] = {
                items: [],
                serverName: serverName || '',
                openedAt: new Date().toISOString(),
                orderId: 'order-table-' + Date.now() + '-' + key,
                orderNumber: orderNumber
            };
        }
        for (const newItem of items) {
            const existing = this._data[key].items.find(
                i => i.product_id === newItem.product_id && (i.note || '') === (newItem.note || '') && !i.sentToKitchen
            );
            if (existing) {
                existing.quantity += Number(newItem.quantity) || 0;
                existing.line_total = Storage.roundMoney(existing.quantity * (Number(existing.price) || 0));
            } else {
                this._data[key].items.push({ ...newItem, sentToKitchen: false });
            }
        }
        if (serverName) this._data[key].serverName = serverName;
        this.save();
        this._syncTableOrder(key);
        if (typeof Orders !== 'undefined' && Orders.updateOrderNumber) {
            Orders.updateOrderNumber();
        }
    },

    getTableTotal(tableNum) {
        const table = this.getTable(tableNum);
        if (!table) return 0;
        return Storage.roundMoney(table.items.reduce((sum, i) => sum + ((Number(i.price) || 0) * (Number(i.quantity) || 0)), 0));
    },

    closeTable(tableNum, options) {
        const num = parseInt(tableNum);
        const key = String(tableNum);
        const table = this._data[key];
        if (!table) return null;

        // If table was cancelled (not paid), mark its linked order deleted so CA updates cleanly
        if (options && options.cancelled && table.orderId) {
            Storage.markOrderDeletedLocally(table.orderId);
            const newRevenue = Storage.addRevenue();
            if (typeof App !== 'undefined' && App.updateRevenue) {
                App.updateRevenue(newRevenue);
            }
        }

        delete this._data[key];
        if (this._editingTable === num) this._editingTable = null;
        if (this._expandedTable === num) this._expandedTable = null;
        this.save();
        return table;
    },

    // ===== LANDING SCREEN =====
    buildLandingGrid() {
        const grid = document.getElementById('landingTablesGrid');
        if (!grid) return;
        grid.innerHTML = '';
        for (let i = 1; i <= 30; i++) {
            const occupied = this.getTable(i);
            const btn = document.createElement('button');
            btn.className = 'landing-table-btn' + (occupied ? ' occupied' : '');
            btn.dataset.table = i;
            btn.innerHTML = occupied
                ? `<span class="lt-num">${i}</span><span class="lt-status">${this.getTableTotal(i).toFixed(0)} DH</span>`
                : `<span class="lt-num">${i}</span><span class="lt-status">Libre</span>`;
            grid.appendChild(btn);
        }
    },

    refreshLanding() {
        this.buildLandingGrid();
        this.updateBadge();
    },

    showLanding() {
        document.getElementById('landingScreen').style.display = '';
        document.getElementById('mainContent').style.display = 'none';
        document.getElementById('tablesFullscreen').style.display = 'none';
        this.refreshLanding();
    },

    showMenu() {
        document.getElementById('landingScreen').style.display = 'none';
        document.getElementById('mainContent').style.display = '';
        document.getElementById('tablesFullscreen').style.display = 'none';
    },

    showOccupiedTables(focusTableNum) {
        if (focusTableNum) {
            const num = parseInt(focusTableNum);
            const occupied = this.getOccupiedTables();
            const idx = occupied.findIndex(t => t.num === num);
            if (idx !== -1) {
                this._currentPage = Math.floor(idx / this.TABLES_PER_PAGE);
                this._expandedTable = num;
            }
        }
        document.getElementById('landingScreen').style.display = 'none';
        document.getElementById('mainContent').style.display = 'none';
        document.getElementById('tablesFullscreen').style.display = '';
        this.renderOccupiedTables();
    },

    bindEvents() {
        // Landing: "A emporter" button
        const emporterBtn = document.getElementById('landingEmporter');
        if (emporterBtn) {
            emporterBtn.addEventListener('click', () => {
                this.showMenu();
                // Set A emporter mode
                document.querySelectorAll('.order-type-btn').forEach(b => b.classList.remove('active'));
                document.querySelector('.order-type-btn[data-type="A emporter"]').classList.add('active');
                document.getElementById('tableNumber').value = '';
                document.getElementById('tableToggleBtn').textContent = '-';
                document.getElementById('tableToggleBtn').classList.remove('has-value');
                Orders.resetTableMode();
                Orders.items = [];
                Orders.render();
                Orders.updateBadge();
            });
        }

        // Landing: table button click
        const landingGrid = document.getElementById('landingTablesGrid');
        if (landingGrid) {
            landingGrid.addEventListener('click', (e) => {
                const btn = e.target.closest('.landing-table-btn');
                if (!btn) return;
                const num = parseInt(btn.dataset.table);
                const occupied = this.getTable(num);

                if (occupied) {
                    // Show occupied tables view focused on this table
                    this.showOccupiedTables(num);
                } else {
                    // Open menu for this new table
                    this.openMenuForTable(num);
                }
            });
        }

        // Top bar Tables button -> show occupied tables full screen
        const btnTables = document.getElementById('btnTables');
        if (btnTables) {
            btnTables.addEventListener('click', () => this.showOccupiedTables());
        }

        // Close occupied tables full screen -> back to landing
        const closeBtn = document.getElementById('tablesFullscreenClose');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.showLanding());
        }
    },

    openMenuForTable(tableNum) {
        this.showMenu();

        // Clear current order
        Orders.items = [];
        Orders._tableMode = parseInt(tableNum);

        // Set up UI
        document.getElementById('tableNumber').value = tableNum;
        document.getElementById('tableToggleBtn').textContent = tableNum;
        document.getElementById('tableToggleBtn').classList.add('has-value');

        document.querySelector('.order-header h2').textContent = `TABLE ${tableNum} — AJOUTER`;
        document.getElementById('btnValidate').textContent = 'Ajouter a Table ' + tableNum;

        document.querySelectorAll('.order-type-btn').forEach(b => b.classList.remove('active'));
        document.querySelector('.order-type-btn[data-type="Sur place"]').classList.add('active');

        Orders.render();
        Orders.updateBadge();
    },

    // ===== OCCUPIED TABLES FULL SCREEN WITH PAGINATION =====
    _currentPage: 0,
    _expandedTable: null,
    _editingTable: null,
    TABLES_PER_PAGE: 6,

    renderOccupiedTables() {
        const occupied = this.getOccupiedTables();
        const container = document.getElementById('tablesListBody');
        const pagination = document.getElementById('tablesPagination');

        if (occupied.length === 0) {
            this._expandedTable = null;
            this._editingTable = null;
            container.innerHTML = '<div class="tables-empty">Aucune table occupee</div>';
            pagination.innerHTML = '';
            return;
        }

        const totalPages = Math.ceil(occupied.length / this.TABLES_PER_PAGE);
        if (this._currentPage >= totalPages) this._currentPage = totalPages - 1;
        if (this._currentPage < 0) this._currentPage = 0;

        const start = this._currentPage * this.TABLES_PER_PAGE;
        const pageTables = occupied.slice(start, start + this.TABLES_PER_PAGE);

        container.innerHTML = pageTables.map(t => {
            const total = t.items.reduce((sum, i) => sum + (i.price * i.quantity), 0);
            const count = t.items.reduce((sum, i) => sum + i.quantity, 0);
            const isExpanded = this._expandedTable === t.num;
            const isEditing = this._editingTable === t.num;

            const itemsList = t.items.map((i, idx) => {
                const newBadge = !i.sentToKitchen ? '<span class="table-item-new-badge">Nouveau</span>' : '';
                if (isEditing) {
                    return `
                        <div class="table-detail-item editing">
                            <span class="table-detail-name">${i.name}${newBadge}${i.note ? ` <small>(${i.note})</small>` : ''}</span>
                            <div class="table-item-controls">
                                <button type="button" class="table-qty-btn" data-table-item-minus="${t.num}" data-idx="${idx}">&minus;</button>
                                <span class="table-qty-val">${i.quantity}</span>
                                <button type="button" class="table-qty-btn" data-table-item-plus="${t.num}" data-idx="${idx}">+</button>
                                <button type="button" class="table-remove-btn" data-table-item-remove="${t.num}" data-idx="${idx}" title="Supprimer">&times;</button>
                            </div>
                            <span class="table-detail-price">${(i.price * i.quantity).toFixed(2)}</span>
                        </div>`;
                }
                return `
                    <div class="table-detail-item">
                        <span class="table-detail-qty">${i.quantity}x</span>
                        <span class="table-detail-name">${i.name}${newBadge}${i.note ? ` <small>(${i.note})</small>` : ''}</span>
                        <span class="table-detail-price">${(i.price * i.quantity).toFixed(2)}</span>
                    </div>`;
            }).join('');

            return `
                <div class="table-card-occupied${isExpanded ? ' expanded' : ''}${isEditing ? ' editing' : ''}" data-table="${t.num}">
                    <div class="table-card-header" data-toggle="${t.num}">
                        <div class="table-card-num">Table ${t.num}</div>
                        <div class="table-card-server">${t.serverName || ''}</div>
                        <div class="table-card-count">${count} art.</div>
                        <div class="table-card-total">${total.toFixed(2)} DH</div>
                        <div class="table-card-arrow">&#9660;</div>
                    </div>
                    <div class="table-card-expand" id="tableExpand-${t.num}">
                        <div class="table-card-items">${itemsList}</div>
                        <div class="table-card-actions">
                            <button class="btn btn-table-add" data-table-add="${t.num}">+ Ajouter</button>
                            <button class="btn btn-table-modify${isEditing ? ' active' : ''}" data-table-modify="${t.num}">${isEditing ? 'Terminer' : 'Modifier'}</button>
                            <button class="btn btn-table-cuisine-new" data-table-cuisine-new="${t.num}">Cuisine (Nouveau)</button>
                            <button class="btn btn-table-cuisine" data-table-cuisine="${t.num}">Cuisine (Tout)</button>
                            ${isEditing ? `<button class="btn btn-table-cancel-all" data-table-cancel="${t.num}">Annuler Table</button>` : ''}
                            <button class="btn btn-table-pay" data-table-pay="${t.num}">Payer</button>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        // Pagination controls
        if (totalPages > 1) {
            pagination.innerHTML = `
                <button class="page-btn page-prev" id="pagePrev" ${this._currentPage === 0 ? 'disabled' : ''}>&#8592; Precedent</button>
                <span class="page-info">${this._currentPage + 1} / ${totalPages}</span>
                <button class="page-btn page-next" id="pageNext" ${this._currentPage >= totalPages - 1 ? 'disabled' : ''}>Suivant &#8594;</button>
            `;
            document.getElementById('pagePrev').addEventListener('click', () => {
                this._currentPage--;
                this.renderOccupiedTables();
            });
            document.getElementById('pageNext').addEventListener('click', () => {
                this._currentPage++;
                this.renderOccupiedTables();
            });
        } else {
            pagination.innerHTML = '';
        }

        // Toggle expand on header click
        container.querySelectorAll('[data-toggle]').forEach(header => {
            header.addEventListener('click', () => {
                const num = parseInt(header.dataset.toggle);
                const wasOpen = this._expandedTable === num;
                this._expandedTable = wasOpen ? null : num;
                if (wasOpen && this._editingTable === num) {
                    this._editingTable = null;
                }
                this.renderOccupiedTables();
            });
        });

        // Bind inline item modify controls
        container.querySelectorAll('[data-table-item-minus]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.changeTableItemQty(parseInt(btn.dataset.tableItemMinus), parseInt(btn.dataset.idx), -1);
            });
        });

        container.querySelectorAll('[data-table-item-plus]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.changeTableItemQty(parseInt(btn.dataset.tableItemPlus), parseInt(btn.dataset.idx), 1);
            });
        });

        container.querySelectorAll('[data-table-item-remove]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.removeTableItem(parseInt(btn.dataset.tableItemRemove), parseInt(btn.dataset.idx));
            });
        });

        // Bind action buttons
        container.querySelectorAll('[data-table-add]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.startAddingToTable(btn.dataset.tableAdd);
            });
        });

        container.querySelectorAll('[data-table-modify]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleEditTable(parseInt(btn.dataset.tableModify));
            });
        });

        container.querySelectorAll('[data-table-cancel]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.cancelTable(parseInt(btn.dataset.tableCancel));
            });
        });

        container.querySelectorAll('[data-table-cuisine-new]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.sendNewToCuisine(btn.dataset.tableCuisineNew);
            });
        });

        container.querySelectorAll('[data-table-cuisine]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.sendToCuisine(btn.dataset.tableCuisine);
            });
        });

        container.querySelectorAll('[data-table-pay]').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                this.payTable(btn.dataset.tablePay);
            });
        });
    },

    toggleEditTable(tableNum) {
        const num = parseInt(tableNum);
        this._expandedTable = num;
        this._editingTable = this._editingTable === num ? null : num;
        this.renderOccupiedTables();
    },

    changeTableItemQty(tableNum, itemIndex, delta) {
        const table = this.getTable(tableNum);
        if (!table || !table.items[itemIndex]) return;
        const item = table.items[itemIndex];

        if (delta > 0) {
            if (item.sentToKitchen) {
                // Keep already-sent quantity separate so Cuisine (Nouveau) picks up the added unit
                this.addItemsToTable(tableNum, [{
                    product_id: item.product_id,
                    name: item.name,
                    quantity: 1,
                    price: item.price,
                    line_total: item.price,
                    note: item.note || ''
                }]);
            } else {
                item.quantity += 1;
                item.line_total = Storage.roundMoney(item.quantity * item.price);
                this.save();
                this._syncTableOrder(tableNum);
            }
        } else if (delta < 0) {
            if (item.quantity <= 1) {
                this.removeTableItem(tableNum, itemIndex);
                return;
            }
            item.quantity -= 1;
            item.line_total = Storage.roundMoney(item.quantity * item.price);
            this.save();
            this._syncTableOrder(tableNum);
        }

        this.renderOccupiedTables();
        this.refreshLanding();
    },

    removeTableItem(tableNum, itemIndex) {
        const table = this.getTable(tableNum);
        if (!table || !table.items[itemIndex]) return;

        if (table.items.length === 1) {
            App.confirm(`Supprimer le dernier article et liberer la Table ${tableNum} ?`, () => {
                this.closeTable(tableNum, { cancelled: true });
                if (this._editingTable === tableNum) this._editingTable = null;
                if (this._expandedTable === tableNum) this._expandedTable = null;
                this.renderOccupiedTables();
                this.refreshLanding();
                App.showToast('Table ' + tableNum + ' liberee');
            });
            return;
        }

        table.items.splice(itemIndex, 1);
        this.save();
        this._syncTableOrder(tableNum);
        this.renderOccupiedTables();
        this.refreshLanding();
    },

    cancelTable(tableNum) {
        App.confirm(`Annuler la Table ${tableNum} et la retirer du CA ? (Pour liberer apres paiement, cliquez Payer)`, () => {
            this.closeTable(tableNum, { cancelled: true });
            if (this._editingTable === tableNum) this._editingTable = null;
            if (this._expandedTable === tableNum) this._expandedTable = null;
            this.renderOccupiedTables();
            this.refreshLanding();
            App.showToast('Table ' + tableNum + ' annulee');
        });
    },

    // ===== SEND KITCHEN TICKET =====
    sendToCuisine(tableNum) {
        const table = this.getTable(tableNum);
        if (!table) return;

        this._printCuisineTicket(tableNum, table.items, '-- CUISINE --');

        // Mark all items as sent
        table.items.forEach(item => item.sentToKitchen = true);
        this.save();
        this.renderOccupiedTables();
    },

    // Send ONLY new (unsent) items to kitchen
    sendNewToCuisine(tableNum) {
        const table = this.getTable(tableNum);
        if (!table) return;

        const newItems = table.items.filter(i => !i.sentToKitchen);
        if (newItems.length === 0) {
            App.showToast('Pas de nouveaux articles');
            return;
        }

        this._printCuisineTicket(tableNum, newItems, '-- CUISINE (NOUVEAU) --');

        // Mark new items as sent
        newItems.forEach(item => item.sentToKitchen = true);
        this.save();
        this.renderOccupiedTables();
    },

    _printCuisineTicket(tableNum, items, header) {
        const table = this.getTable(tableNum);
        const total = items.reduce((sum, i) => sum + ((Number(i.price) || 0) * (Number(i.quantity) || 0)), 0);
        const date = new Date();
        const timeStr = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

        const itemsRows = items.map(item => {
            const qty = Number(item.quantity) || 0;
            const unitPrice = Number(item.price) || 0;
            const lineTotal = qty * unitPrice;
            return `
            <tr>
                <td class="item-qty">${qty}x</td>
                <td class="item-name"><strong>${item.name}</strong>${item.note ? `<br><span class="kitchen-note">** ${item.note} **</span>` : ''}</td>
                <td class="item-price">${lineTotal.toFixed(2)}</td>
            </tr>`;
        }).join('');

        const serverLine = table.serverName ? `<br>Serveur: ${table.serverName}` : '';

        document.getElementById('receipt').innerHTML = `
            <div class="receipt-header">
                <h2>${header}</h2>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-info" style="text-align:center;">
                <strong style="font-size:14px;">Table ${tableNum}</strong>
                <br><strong style="font-size:13px;">SUR PLACE</strong><br>
                ${timeStr}${serverLine}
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
                <tbody>
                    ${itemsRows}
                </tbody>
            </table>
            <div class="receipt-total">
                <span>TOTAL:</span>
                <span>${total.toFixed(2)} DH</span>
            </div>
            <hr class="receipt-separator">
        `;

        setTimeout(() => window.print(), 300);
        App.showToast('Ticket cuisine envoye - Table ' + tableNum);
    },

    // ===== ADD MORE ITEMS =====
    startAddingToTable(tableNum) {
        const num = parseInt(tableNum);
        Orders._returnToTables = num;
        this.openMenuForTable(num);
    },

    // ===== PAY TABLE (caisse receipt only) =====
    payTable(tableNum) {
        const table = this.getTable(tableNum);
        if (!table) return;

        const total = this.getTableTotal(tableNum);

        Orders._tablePayMode = parseInt(tableNum);
        Orders._tablePayItems = table.items;
        Orders._tablePayTotal = total;
        Orders._tablePayServer = table.serverName;

        document.getElementById('paymentTotal').textContent = total.toFixed(2) + ' DH';
        document.getElementById('paymentAmount').value = '';
        document.getElementById('paymentChangeRow').style.display = 'none';
        document.getElementById('paymentError').style.display = 'none';
        App.openModal('paymentModal');
    },

    // Called from Orders.confirmPayment when in table pay mode
    confirmTablePayment(paid) {
        const tableNum = Orders._tablePayMode;
        const table = this.getTable(tableNum);
        if (!table) return;

        const total = this.getTableTotal(tableNum);
        const change = paid > 0 ? Storage.roundMoney(paid - total) : 0;

        // Ensure table has a linked order identity (for legacy tables opened before auto-sync)
        if (!table.orderId) table.orderId = 'order-table-' + Date.now() + '-' + tableNum;
        if (!table.orderNumber) {
            table.orderNumber = Storage.getOrderNumber();
            Storage.incrementOrderNumber();
        }
        const orderNumber = table.orderNumber;

        // Finalize the SAME linked order (marks paid, zero double-counting)
        const order = this._buildTableOrder(tableNum, {
            unpaid: false,
            paidAt: new Date().toISOString()
        });

        Storage.upsertOrder(order);
        Orders.lastOrder = order;

        const newRevenue = Storage.addRevenue();
        App.updateRevenue(newRevenue);
        Orders.updateOrderNumber();

        this.closeTable(tableNum);

        Orders._tablePayMode = null;
        Orders._tablePayItems = null;
        Orders._tablePayTotal = null;
        Orders._tablePayServer = null;

        // Print ONLY caisse receipt (not kitchen — that was already sent)
        Orders.showSuccessAndPrintCaisse(order, paid, change, orderNumber, total);
    },

    getOccupiedCount() {
        return Object.keys(this._data).length;
    },

    updateBadge() {
        const badge = document.getElementById('tablesBadge');
        if (!badge) return;
        const count = this.getOccupiedCount();
        badge.textContent = count;
        badge.style.display = count > 0 ? '' : 'none';
    }
};
