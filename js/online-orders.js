// js/online-orders.js — Lightweight real-time popup for website / delivery orders

const OnlineOrders = {
    orders: [],
    _channel: null,
    _pollTimer: null,
    _seenPendingIds: new Set(),
    _initializedFetch: false,
    _setupMissing: false,
    _filter: 'active', // 'active' | 'all'
    _bound: false,
    _repeatAlertTimer: null,
    _baseTitle: document.title || 'Crispi POS',

    init() {
        if (this._bound) return;
        this._bound = true;

        const btn = document.getElementById('btnOnlineOrders');
        if (btn) btn.addEventListener('click', () => this.open());

        const closeBtn = document.getElementById('onlineOrdersClose');
        if (closeBtn) closeBtn.addEventListener('click', () => App.closeModal('onlineOrdersModal'));

        const refreshBtn = document.getElementById('onlineOrdersRefresh');
        if (refreshBtn) refreshBtn.addEventListener('click', () => this.fetchOrders({ manual: true }));

        const notifyBtn = document.getElementById('onlineOrdersNotifyBtn');
        if (notifyBtn) notifyBtn.addEventListener('click', () => this.enableNotifications());

        const testNotifyBtn = document.getElementById('onlineOrdersTestNotify');
        if (testNotifyBtn) testNotifyBtn.addEventListener('click', () => this.testNotification());

        document.querySelectorAll('.oo-filter-btn').forEach(b => {
            b.addEventListener('click', () => {
                document.querySelectorAll('.oo-filter-btn').forEach(x => x.classList.remove('active'));
                b.classList.add('active');
                this._filter = b.dataset.filter;
                this.render();
            });
        });

        const list = document.getElementById('onlineOrdersList');
        if (list) {
            list.addEventListener('click', (e) => {
                const actionBtn = e.target.closest('[data-oo-action]');
                if (!actionBtn) return;
                const id = actionBtn.dataset.ooId;
                const action = actionBtn.dataset.ooAction;
                if (action === 'accept') this.acceptOrder(id);
                if (action === 'reprint') this.reprintOrder(id);
                if (action === 'driver') this.sendToDriver(id);
                if (action === 'deliver') this.markDelivered(id);
                if (action === 'reject') this.rejectOrder(id);
            });
        }

        // Load cached online orders immediately for offline viewing
        this.orders = Storage._get('crispi_online_orders_cache') || [];
        this.updateBadge();
        this.updateNotifyButton();
    },

    onSupabaseReady() {
        if (!Storage.isOnline()) return;
        this.fetchOrders();
        this.subscribeRealtime();
        if (!this._pollTimer) {
            this._pollTimer = setInterval(() => {
                if (Storage.isOnline()) this.fetchOrders();
            }, 20000);
        }
    },

    subscribeRealtime() {
        if (!Storage._supabase || this._channel) return;
        try {
            this._channel = Storage._supabase
                .channel('online_orders_live')
                .on('postgres_changes', { event: '*', schema: 'public', table: 'online_orders' }, () => {
                    this.fetchOrders();
                })
                .subscribe();
        } catch (e) {
            console.log('Realtime unavailable, using polling fallback:', e);
        }
    },

    async fetchOrders(options) {
        if (!Storage.isOnline()) {
            this._setupMissing = false;
            this.render();
            if (options && options.manual) App.showToast('Hors ligne');
            return;
        }

        try {
            const { data, error } = await Storage._supabase
                .from('online_orders')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(50);

            if (error) {
                // Table not created yet (42P01 / PGRST205) — show friendly setup state instead of crashing
                if (error.code === '42P01' || error.code === 'PGRST205' || /online_orders/i.test(error.message || '')) {
                    this._setupMissing = true;
                    this.render();
                    return;
                }
                console.error('Online orders fetch error:', error);
                if (options && options.manual) App.showToast('Erreur de chargement');
                return;
            }

            this._setupMissing = false;
            const rows = Array.isArray(data) ? data : [];
            const incomingNew = [];

            for (const row of rows) {
                if ((row.status || 'pending') === 'pending' && !this._seenPendingIds.has(String(row.id))) {
                    this._seenPendingIds.add(String(row.id));
                    if (this._initializedFetch) incomingNew.push(row);
                }
            }

            this._initializedFetch = true;
            // Preserve any active local demo preview card across background fetches
            const existingDemo = this.orders.find(x => x.isDemo);
            this.orders = existingDemo ? [existingDemo, ...rows] : rows;
            Storage._set('crispi_online_orders_cache', rows);
            this.updateBadge();
            this.render();

            if (incomingNew.length > 0) {
                this.notifyNewOrders(incomingNew);
                this.open();
            } else if (options && options.manual) {
                App.showToast('Commandes actualisees');
            }
        } catch (e) {
            console.error('Online orders fetch failed:', e);
        }
    },

    open() {
        this.render();
        App.openModal('onlineOrdersModal');
        if (Storage.isOnline()) this.fetchOrders();
    },

    getPendingCount() {
        return this.orders.filter(o => (o.status || 'pending') === 'pending').length;
    },

    updateBadge() {
        const badge = document.getElementById('onlineOrdersBadge');
        const btn = document.getElementById('btnOnlineOrders');
        const count = this.getPendingCount();

        if (badge) {
            badge.textContent = count;
            badge.style.display = count > 0 ? '' : 'none';
        }
        if (btn) {
            btn.classList.toggle('has-pending', count > 0);
        }

        // Update browser tab title so staff spot pending orders from any tab
        document.title = count > 0 ? `(${count}) Commande en ligne! — ${this._baseTitle}` : this._baseTitle;

        // Continuous loud kitchen alert while any order stays pending (stops immediately on Accept/Reject)
        if (count > 0 && !this._repeatAlertTimer) {
            this._repeatAlertTimer = setInterval(() => {
                if (this.getPendingCount() > 0) this.playAlertSound();
                else this._stopRepeatAlert();
            }, 2200);
        } else if (count === 0) {
            this._stopRepeatAlert();
        }
    },

    _stopRepeatAlert() {
        if (this._repeatAlertTimer) {
            clearInterval(this._repeatAlertTimer);
            this._repeatAlertTimer = null;
        }
    },

    updateNotifyButton() {
        const btn = document.getElementById('onlineOrdersNotifyBtn');
        if (!btn) return;
        if (typeof Notification === 'undefined') {
            btn.textContent = 'Alertes non supportees';
            btn.disabled = true;
            return;
        }
        if (Notification.permission === 'granted') {
            btn.textContent = 'Notifications: ON';
            btn.classList.add('active');
        } else if (Notification.permission === 'denied') {
            btn.textContent = 'Notifications bloquees';
            btn.classList.remove('active');
        } else {
            btn.textContent = 'Activer notifications';
            btn.classList.remove('active');
        }
    },

    async enableNotifications() {
        // Also unlock Web Audio on user gesture
        this.playAlertSound();
        if (typeof Notification === 'undefined') {
            App.showToast('Son active (notifications non supportees)');
            return;
        }
        try {
            const perm = await Notification.requestPermission();
            this.updateNotifyButton();
            if (perm === 'granted') {
                this._showSystemNotification('Crispi POS', 'Notifications des commandes en ligne activees.');
                App.showToast('Notifications activees');
            } else if (perm === 'denied') {
                App.showToast('Autorisez les notifications dans le navigateur');
            }
        } catch {
            App.showToast('Impossible d\'activer les notifications');
        }
    },

    testNotification() {
        // Add a clearly marked local-only demo card (never touches CA or Supabase)
        if (!this.orders.some(o => o.isDemo)) {
            const demoOrder = {
                id: 'demo-preview',
                order_number: 999,
                isDemo: true,
                customer_name: 'Youssef (TEST)',
                customer_phone: '0612345678',
                delivery_address: 'Hay Salam, Rue 12 (Demo)',
                latitude: 33.5731,
                longitude: -7.5898,
                notes: 'Sonner a la porte',
                items: [
                    { name: 'Chawarma Mix', quantity: 2, price: 30, note: 'Sans tomate' },
                    { name: 'Frites', quantity: 1, price: 10, note: '' }
                ],
                total: 70,
                status: 'pending',
                created_at: new Date().toISOString()
            };
            this.orders.unshift(demoOrder);
            this.updateBadge();
            this.render();
        }
        this.open();
        this.notifyNewOrders([this.orders.find(o => o.isDemo)]);
    },

    notifyNewOrders(newOrders) {
        this.playAlertSound();
        const first = newOrders[0];
        const count = newOrders.length;
        const title = count === 1
            ? `Nouvelle commande en ligne!`
            : `${count} nouvelles commandes en ligne!`;
        const body = count === 1
            ? `${first.customer_name || 'Client'} — ${this._computeTotal(first).toFixed(2)} DH`
            : `Cliquez pour ouvrir les commandes du site`;

        App.showToast(title);
        this._showSystemNotification(title, body);
    },

    _showSystemNotification(title, body) {
        if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
        try {
            if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
                navigator.serviceWorker.ready.then(reg => {
                    reg.showNotification(title, {
                        body,
                        icon: 'img/logo-almarsa.png',
                        badge: 'img/logo-almarsa.png',
                        tag: 'crispi-online-order',
                        renotify: true,
                        requireInteraction: true
                    });
                }).catch(() => {});
            } else {
                const n = new Notification(title, { body, icon: 'img/logo-almarsa.png', tag: 'crispi-online-order' });
                n.onclick = () => {
                    window.focus();
                    this.open();
                    n.close();
                };
            }
        } catch { /* ignore */ }
    },

    _esc(val) {
        return String(val == null ? '' : val)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    },

    _safeMapsUrl(o) {
        const raw = o.location_url || '';
        if (raw) {
            try {
                const u = new URL(raw);
                if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
            } catch { /* fall through */ }
        }
        if (o.latitude != null && o.longitude != null && o.latitude !== '' && o.longitude !== '') {
            const lat = Number(o.latitude);
            const lng = Number(o.longitude);
            if (!isNaN(lat) && !isNaN(lng)) {
                return `https://www.google.com/maps?q=${encodeURIComponent(lat + ',' + lng)}`;
            }
        }
        if (o.delivery_address) {
            return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.delivery_address)}`;
        }
        return '';
    },

    _normalizeItems(o) {
        let items = o.items;
        if (typeof items === 'string') {
            try { items = JSON.parse(items); } catch { items = []; }
        }
        if (!Array.isArray(items)) return [];
        return items.map(i => {
            const qty = Number(i.quantity || i.qty) || 1;
            const price = Number(i.price) || 0;
            return {
                product_id: i.product_id || i.id || '',
                name: String(i.name || 'Article'),
                quantity: qty,
                price: price,
                line_total: Storage.roundMoney(qty * price),
                note: String(i.note || '')
            };
        });
    },

    _computeTotal(o) {
        if (o.total != null && !isNaN(Number(o.total))) {
            return Storage.roundMoney(Number(o.total));
        }
        return Storage.roundMoney(this._normalizeItems(o).reduce((s, i) => s + i.line_total, 0));
    },

    _statusLabel(status) {
        switch (status || 'pending') {
            case 'pending': return { text: 'Nouvelle', cls: 'oo-status-pending' };
            case 'accepted': return { text: 'En cours', cls: 'oo-status-accepted' };
            case 'delivering': return { text: 'En livraison', cls: 'oo-status-delivering' };
            case 'delivered': return { text: 'Livree', cls: 'oo-status-delivered' };
            case 'rejected': return { text: 'Refusee', cls: 'oo-status-rejected' };
            default: return { text: status, cls: 'oo-status-accepted' };
        }
    },

    render() {
        const list = document.getElementById('onlineOrdersList');
        const subtitle = document.getElementById('onlineOrdersStatus');
        if (!list) return;

        if (subtitle) {
            subtitle.textContent = Storage.isOnline()
                ? (this._setupMissing ? 'Table Supabase en attente' : 'En direct')
                : 'Hors ligne';
            subtitle.className = 'oo-conn-badge ' + (Storage.isOnline() && !this._setupMissing ? 'online' : 'offline');
        }

        if (this._setupMissing && !this.orders.some(o => o.isDemo)) {
            list.innerHTML = `
                <div class="oo-empty">
                    <div class="oo-empty-title">Pret pour votre site web</div>
                    <p>Creez la table <strong>online_orders</strong> dans Supabase avec le fichier <code>docs/online-orders-supabase.sql</code> pour recevoir les commandes du site en direct ici. Cliquez sur <strong>Tester</strong> ci-dessus pour voir un apercu.</p>
                </div>`;
            return;
        }

        const filtered = this._filter === 'active'
            ? this.orders.filter(o => !['delivered', 'rejected'].includes(o.status || 'pending'))
            : this.orders;

        if (filtered.length === 0) {
            list.innerHTML = `
                <div class="oo-empty">
                    <div class="oo-empty-title">Aucune commande en ligne</div>
                    <p>Les nouvelles commandes du site apparaitront ici automatiquement.</p>
                </div>`;
            return;
        }

        list.innerHTML = filtered.map(o => {
            const id = String(o.id);
            const status = o.status || 'pending';
            const badge = this._statusLabel(status);
            const items = this._normalizeItems(o);
            const total = this._computeTotal(o);
            const mapsUrl = this._safeMapsUrl(o);
            const timeStr = o.created_at
                ? new Date(o.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
                : '';
            const orderRef = o.isDemo ? 'DEMO' : (o.order_number ? `#W-${o.order_number}` : `#W-${id.slice(-4)}`);

            const itemsHtml = items.map(i => `
                <div class="oo-item-row">
                    <span><strong>${i.quantity}x</strong> ${this._esc(i.name)}${i.note ? ` <em class="oo-item-note">(${this._esc(i.note)})</em>` : ''}</span>
                    <span>${i.line_total.toFixed(2)}</span>
                </div>`).join('');

            const phoneRaw = String(o.customer_phone || '');
            const phoneTel = phoneRaw.replace(/[^+\d]/g, '');

            let actionsHtml = '';
            if (status === 'pending') {
                actionsHtml = `
                    <button class="btn oo-btn-accept" data-oo-action="accept" data-oo-id="${this._esc(id)}">Accepter &amp; Imprimer</button>
                    <button class="btn oo-btn-reject" data-oo-action="reject" data-oo-id="${this._esc(id)}">Refuser</button>`;
            } else if (status === 'accepted' || status === 'delivering') {
                actionsHtml = `
                    <button class="btn oo-btn-driver" data-oo-action="driver" data-oo-id="${this._esc(id)}">Envoyer Livreur</button>
                    <button class="btn oo-btn-reprint" data-oo-action="reprint" data-oo-id="${this._esc(id)}">Imprimer</button>
                    <button class="btn oo-btn-deliver" data-oo-action="deliver" data-oo-id="${this._esc(id)}">Livree</button>`;
            } else if (status === 'delivered') {
                actionsHtml = `
                    <button class="btn oo-btn-reprint" data-oo-action="reprint" data-oo-id="${this._esc(id)}">Re-imprimer</button>`;
            }

            return `
                <div class="oo-card oo-card-${this._esc(status)}">
                    <div class="oo-card-header">
                        <div class="oo-card-title">
                            <span class="oo-ref">${this._esc(orderRef)}</span>
                            <span class="oo-time">${this._esc(timeStr)}</span>
                        </div>
                        <span class="oo-status ${badge.cls}">${this._esc(badge.text)}</span>
                    </div>
                    <div class="oo-customer">
                        <div><strong>${this._esc(o.customer_name || 'Client')}</strong>${phoneTel ? ` · <a href="tel:${this._esc(phoneTel)}" class="oo-phone">${this._esc(phoneRaw)}</a>` : ''}</div>
                        ${o.delivery_address ? `<div class="oo-address">${this._esc(o.delivery_address)}</div>` : ''}
                        ${o.notes ? `<div class="oo-note">Note: ${this._esc(o.notes)}</div>` : ''}
                        ${mapsUrl ? `<a href="${this._esc(mapsUrl)}" target="_blank" rel="noopener noreferrer" class="oo-maps-link">Ouvrir localisation</a>` : ''}
                    </div>
                    <div class="oo-items">${itemsHtml}</div>
                    <div class="oo-card-footer">
                        <span class="oo-total">${total.toFixed(2)} DH</span>
                        <div class="oo-actions">${actionsHtml}</div>
                    </div>
                </div>`;
        }).join('');
    },

    _findOrder(id) {
        return this.orders.find(o => String(o.id) === String(id)) || null;
    },

    _toPosOrder(o) {
        const posId = 'order-online-' + String(o.id);
        const existing = (Storage._get('crispi_orders') || []).find(x => x && x.id === posId);
        let orderNumber = existing ? existing.orderNumber : null;
        if (!orderNumber) {
            orderNumber = Storage.getOrderNumber();
            Storage.incrementOrderNumber();
        }
        const items = this._normalizeItems(o);
        const total = this._computeTotal(o);
        return {
            id: posId,
            orderNumber,
            items,
            total,
            orderType: 'En ligne',
            serverName: 'Site Web',
            tableNumber: '',
            customerName: o.customer_name || '',
            customerPhone: o.customer_phone || '',
            deliveryAddress: o.delivery_address || '',
            locationUrl: this._safeMapsUrl(o),
            timestamp: o.created_at || new Date().toISOString()
        };
    },

    async _updateRemoteStatus(id, status) {
        const o = this._findOrder(id);
        if (o) {
            o.status = status;
            if (!o.isDemo) {
                Storage._set('crispi_online_orders_cache', this.orders.filter(x => !x.isDemo));
            }
            this.updateBadge();
            this.render();
        }
        if (o && o.isDemo) return;
        if (Storage.isOnline()) {
            try {
                await Storage._supabase
                    .from('online_orders')
                    .update({ status, updated_at: new Date().toISOString() })
                    .eq('id', id);
            } catch (e) {
                console.error('Failed to update online order status:', e);
            }
        }
    },

    async acceptOrder(id) {
        const o = this._findOrder(id);
        if (!o) return;

        // Demo card never writes to CA, orders, or Supabase
        if (o.isDemo) {
            await this._updateRemoteStatus(id, 'accepted');
            App.showToast('Demo acceptee (hors CA)');
            return;
        }

        // Save into crispi_orders so it counts in the daily 07:00 → 06:59 CA with zero double-counting
        const posOrder = this._toPosOrder(o);
        Storage.upsertOrder(posOrder);
        Orders.lastOrder = posOrder;

        const newRevenue = Storage.addRevenue();
        App.updateRevenue(newRevenue);
        if (typeof Orders !== 'undefined' && Orders.updateOrderNumber) {
            Orders.updateOrderNumber();
        }

        await this._updateRemoteStatus(id, 'accepted');
        this.printOnlineOrder(o, posOrder);
        App.showToast('Commande en ligne acceptee');
    },

    reprintOrder(id) {
        const o = this._findOrder(id);
        if (!o) return;
        if (o.isDemo) {
            App.showToast('Demo — impression desactivee');
            return;
        }
        const posOrder = this._toPosOrder(o);
        this.printOnlineOrder(o, posOrder);
    },

    printOnlineOrder(rawOrder, posOrder) {
        const mode = Orders.getPrinterMode();
        const cuisineHtml = this.buildDeliveryKitchenReceipt(rawOrder, posOrder);
        const clientHtml = this.buildDeliveryClientReceipt(rawOrder, posOrder);

        if (mode === 'single') {
            document.getElementById('receipt').innerHTML =
                cuisineHtml + '<div class="receipt-cut"></div>' + clientHtml;
            setTimeout(() => window.print(), 250);
        } else {
            document.getElementById('receipt').innerHTML = cuisineHtml;
            // Reuse Orders afterprint hook cleanly for second ticket
            Orders._pendingCaissePrint = null;
            this._pendingClientHtml = clientHtml;
            setTimeout(() => window.print(), 250);
        }
    },

    buildDeliveryKitchenReceipt(rawOrder, posOrder) {
        const timeStr = new Date(posOrder.timestamp).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        const rows = posOrder.items.map(i => `
            <tr>
                <td class="item-qty">${i.quantity}x</td>
                <td class="item-name"><strong>${this._esc(i.name)}</strong>${i.note ? `<br><span class="kitchen-note">** ${this._esc(i.note)} **</span>` : ''}</td>
                <td class="item-price">${i.line_total.toFixed(2)}</td>
            </tr>`).join('');
        return `
            <div class="receipt-header"><h2>-- CUISINE (EN LIGNE) --</h2></div>
            <hr class="receipt-separator">
            <div class="receipt-info" style="text-align:center;">
                <strong style="font-size:14px;">Commande #${String(posOrder.orderNumber).padStart(4, '0')}</strong><br>
                <strong>LIVRAISON SITE WEB</strong><br>${timeStr}
                ${rawOrder.customer_name ? `<br>Client: ${this._esc(rawOrder.customer_name)}` : ''}
                ${rawOrder.notes ? `<br><strong>Note: ${this._esc(rawOrder.notes)}</strong>` : ''}
            </div>
            <hr class="receipt-separator">
            <table class="receipt-items">
                <thead><tr><th class="col-qty">Qte</th><th class="col-name">Article</th><th class="col-price">Prix</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <div class="receipt-total"><span>TOTAL:</span><span>${posOrder.total.toFixed(2)} DH</span></div>
            <hr class="receipt-separator">`;
    },

    buildDeliveryClientReceipt(rawOrder, posOrder) {
        const date = new Date(posOrder.timestamp);
        const dateStr = date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
        const timeStr = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const mapsUrl = this._safeMapsUrl(rawOrder);
        const rows = posOrder.items.map(i => `
            <tr>
                <td class="item-qty">${i.quantity}x</td>
                <td class="item-name">${this._esc(i.name)}${i.note ? `<br><small class="item-note">${this._esc(i.note)}</small>` : ''}</td>
                <td class="item-price">${i.line_total.toFixed(2)}</td>
            </tr>`).join('');
        return `
            <div class="receipt-header">
                <img src="img/logo-almarsa-ticket.png" alt="Al Marsa" class="receipt-logo">
                <h2>CRISPI</h2>
                <p>Restaurant &amp; Poissons Al Marsa</p>
                <p>Tel: 06 04 08 49 17</p>
            </div>
            <hr class="receipt-separator">
            <div class="receipt-info">
                <strong>Commande #${String(posOrder.orderNumber).padStart(4, '0')}</strong><br>
                <strong>LIVRAISON SITE WEB</strong><br>
                Date: ${dateStr} ${timeStr}
                ${rawOrder.customer_name ? `<br>Client: <strong>${this._esc(rawOrder.customer_name)}</strong>` : ''}
                ${rawOrder.customer_phone ? `<br>Tel: <strong>${this._esc(rawOrder.customer_phone)}</strong>` : ''}
                ${rawOrder.delivery_address ? `<br>Adresse: ${this._esc(rawOrder.delivery_address)}` : ''}
                ${mapsUrl ? `<br>GPS: ${this._esc(mapsUrl)}` : ''}
            </div>
            <hr class="receipt-separator">
            <table class="receipt-items">
                <thead><tr><th class="col-qty">Qte</th><th class="col-name">Article</th><th class="col-price">Prix</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <div class="receipt-total"><span>TOTAL A PAYER:</span><span>${posOrder.total.toFixed(2)} DH</span></div>
            <hr class="receipt-separator">
            <div class="receipt-footer"><p><strong>Merci et bon appetit!</strong></p><p>Crispi - Al Marsa</p></div>`;
    },

    _flushPendingPrint() {
        if (!this._pendingClientHtml) return;
        const html = this._pendingClientHtml;
        this._pendingClientHtml = null;
        document.getElementById('receipt').innerHTML = html;
        setTimeout(() => window.print(), 500);
    },

    async sendToDriver(id) {
        const o = this._findOrder(id);
        if (!o) return;
        const items = this._normalizeItems(o);
        const total = this._computeTotal(o);
        const mapsUrl = this._safeMapsUrl(o);

        const lines = [
            `LIVRAISON CRISPI`,
            o.customer_name ? `Client: ${o.customer_name}` : '',
            o.customer_phone ? `Tel: ${o.customer_phone}` : '',
            o.delivery_address ? `Adresse: ${o.delivery_address}` : '',
            mapsUrl ? `Localisation: ${mapsUrl}` : '',
            '',
            ...items.map(i => `- ${i.quantity}x ${i.name}${i.note ? ` (${i.note})` : ''}`),
            '',
            `TOTAL: ${total.toFixed(2)} DH (Cash)`
        ].filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''));

        const msg = lines.join('\n');
        await this._updateRemoteStatus(id, 'delivering');

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(msg).catch(() => {});
        }
        window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
        App.showToast('Message livreur pret');
    },

    async markDelivered(id) {
        await this._updateRemoteStatus(id, 'delivered');
        App.showToast('Commande marquee livree');
    },

    rejectOrder(id) {
        const o = this._findOrder(id);
        if (!o) return;
        if (o.isDemo) {
            this.orders = this.orders.filter(x => !x.isDemo);
            this.updateBadge();
            this.render();
            App.showToast('Demo fermee');
            return;
        }
        App.confirm(`Refuser la commande en ligne de ${o.customer_name || 'ce client'} ?`, async () => {
            await this._updateRemoteStatus(id, 'rejected');
            // If it was previously accepted, remove it from CA consistently
            if (Storage.markOrderDeletedLocally('order-online-' + String(o.id))) {
                App.updateRevenue(Storage.addRevenue());
            }
            App.showToast('Commande refusee');
        });
    },

    _audioCtx: null,

    playAlertSound() {
        try {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (!Ctx) return;
            if (!this._audioCtx || this._audioCtx.state === 'closed') {
                this._audioCtx = new Ctx();
            }
            const ctx = this._audioCtx;
            const playPattern = () => {
                // Loud, high-clarity kitchen alert: rapid "te-te-te-te" ring
                const start = ctx.currentTime;
                const notes = [
                    { freq: 1175, t: 0.00, dur: 0.13 },
                    { freq: 1568, t: 0.16, dur: 0.13 },
                    { freq: 1175, t: 0.34, dur: 0.13 },
                    { freq: 1568, t: 0.50, dur: 0.18 },
                    { freq: 1175, t: 0.78, dur: 0.13 },
                    { freq: 1568, t: 0.94, dur: 0.22 }
                ];
                for (const n of notes) {
                    const osc = ctx.createOscillator();
                    const gain = ctx.createGain();
                    osc.type = 'square';
                    osc.frequency.setValueAtTime(n.freq, start + n.t);
                    gain.gain.setValueAtTime(0.001, start + n.t);
                    gain.gain.linearRampToValueAtTime(0.45, start + n.t + 0.015);
                    gain.gain.setValueAtTime(0.45, start + n.t + n.dur - 0.025);
                    gain.gain.linearRampToValueAtTime(0.001, start + n.t + n.dur);
                    osc.connect(gain);
                    gain.connect(ctx.destination);
                    osc.start(start + n.t);
                    osc.stop(start + n.t + n.dur + 0.01);
                }
            };
            if (ctx.state === 'suspended') {
                ctx.resume().then(playPattern).catch(() => {});
            } else {
                playPattern();
            }
        } catch { /* autoplay blocked */ }
    }
};
