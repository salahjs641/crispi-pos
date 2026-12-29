// js/storage.js — Data persistence layer (localStorage + Supabase + offline queue)

const Storage = {
    // ===== LOCAL STORAGE =====
    _get(key) {
        try {
            const val = localStorage.getItem(key);
            return val ? JSON.parse(val) : null;
        } catch { return null; }
    },

    _set(key, value) {
        try {
            localStorage.setItem(key, JSON.stringify(value));
            return true;
        } catch (e) {
            console.error('localStorage write failed:', e);
            return false;
        }
    },

    // ===== SUPABASE CLIENT =====
    _supabase: null,

    async initSupabase() {
        if (!SUPABASE_ENABLED || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
            console.log('Supabase not configured — running in offline mode');
            return false;
        }
        try {
            const script = document.createElement('script');
            script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
            await new Promise((resolve, reject) => {
                script.onload = resolve;
                script.onerror = reject;
                document.head.appendChild(script);
            });
            this._supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
            console.log('Supabase connected');

            // Process offline queue
            await this.processOfflineQueue();

            // Start auto-sync scheduler
            this.startAutoSync();

            // Listen for online/offline events
            window.addEventListener('online', () => {
                console.log('Back online — processing queue');
                this.processOfflineQueue();
            });

            return true;
        } catch (e) {
            console.error('Supabase init failed:', e);
            return false;
        }
    },

    isOnline() {
        return this._supabase !== null && navigator.onLine;
    },

    // ===== PRODUCTS =====
    getProducts() {
        const stored = this._get('crispi_products');
        if (!stored) return [...DEFAULT_PRODUCTS];

        // Always restore original image paths and descriptions for default products
        const defaultMap = {};
        DEFAULT_PRODUCTS.forEach(p => { defaultMap[p.id] = p; });

        const removedCats = ['petit-dejeuner', 'omlet', 'ftour-beldi', 'ftour-fassi', 'ftour-chamali', 'ftour-express', 'chawarma'];
        const removedIds = ['am-01', 'am-02', 'am-03', 'am-04', 'am-05', 'am-06', 'am-07', 'am-08', 'am-11'];
        const processed = stored
            .filter(p => !removedCats.includes(p.category) && !removedIds.includes(p.id))
            .map(p => {
                // For default products, always use the correct file path, category and description
                if (defaultMap[p.id]) {
                    p.image = defaultMap[p.id].image;
                    p.category = defaultMap[p.id].category;
                    p.name = defaultMap[p.id].name;
                    if (defaultMap[p.id].description) p.description = defaultMap[p.id].description;
                }
                // For custom products, fallback to placeholder if image is missing
                if (!p.image || p.image === '' || p.image === 'undefined' || p.image === 'null') {
                    p.image = PLACEHOLDER_IMG;
                }
                return p;
            });

    // Add any new default products that are not currently in stored products
    const storedIds = new Set(processed.map(p => p.id));
    DEFAULT_PRODUCTS.forEach(dp => {
        if (!storedIds.has(dp.id)) {
            processed.push({ ...dp });
        }
    });

    return processed;
},

    saveProducts(products) {
        this._set('crispi_products', products);
        this._syncProductsToSupabase(products);
    },

    addProduct(product) {
        const products = this.getProducts();
        product.id = product.id || 'custom-' + Date.now();
        products.push(product);
        this.saveProducts(products);
        return product;
    },

    updateProduct(id, updates) {
        const products = this.getProducts();
        const idx = products.findIndex(p => p.id === id);
        if (idx === -1) return null;
        products[idx] = { ...products[idx], ...updates };
        this.saveProducts(products);
        return products[idx];
    },

    deleteProduct(id) {
        const products = this.getProducts().filter(p => p.id !== id);
        this.saveProducts(products);
    },

    // ===== REVENUE (Chiffre d'Affaires) — single source of truth: 7 AM → 6:59 AM business day =====
    BUSINESS_DAY_RESET_HOUR: 7,

    roundMoney(amount) {
        return Math.round((Number(amount) || 0) * 100) / 100;
    },

    sumOrders(orders) {
        return this.roundMoney((orders || []).reduce((sum, o) => sum + (Number(o.total) || 0), 0));
    },

    getRevenue() {
        return this.sumOrders(this.getTodayOrders());
    },

    addRevenue() {
        const newTotal = this.getRevenue();
        this._set('crispi_revenue', newTotal);
        this._syncRevenueToSupabase(newTotal);
        return newTotal;
    },

    // Get local date string YYYY-MM-DD (in device's local timezone, NOT UTC)
    _localDateStr(date) {
        const d = date ? new Date(date) : new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    },

    // Map any timestamp to its business day YYYY-MM-DD (07:00 → 06:59 next morning local time)
    getBusinessDateStr(date) {
        const d = date ? new Date(date) : new Date();
        if (isNaN(d.getTime())) return null;
        if (d.getHours() < this.BUSINESS_DAY_RESET_HOUR) {
            d.setDate(d.getDate() - 1);
        }
        return this._localDateStr(d);
    },

    // Get all orders belonging to a specific business day (07:00 → 06:59 next morning)
    getOrdersForBusinessDay(dateStr, options) {
        const target = dateStr || this.getBusinessDateStr();
        const includeDeleted = !!(options && options.includeDeleted);
        const orders = this._get('crispi_orders') || [];
        return orders.filter(o => {
            if (!o || !o.timestamp) return false;
            if (!includeDeleted && o.deleted) return false;
            return this.getBusinessDateStr(o.timestamp) === target;
        });
    },

    getDeletedOrdersForBusinessDay(dateStr) {
        const target = dateStr || this.getBusinessDateStr();
        const orders = this._get('crispi_orders') || [];
        return orders.filter(o => {
            if (!o || !o.timestamp || !o.deleted) return false;
            return this.getBusinessDateStr(o.timestamp) === target;
        });
    },

    // Get current business day's non-deleted orders (07:00 → 06:59)
    getTodayOrders() {
        return this.getOrdersForBusinessDay(this.getBusinessDateStr());
    },

    // Product breakdown for a business day — ALL menu products, even unsold ones
    getTodayProductBreakdown(dateStr) {
        const allProducts = this.getProducts();
        const todayOrders = dateStr ? this.getOrdersForBusinessDay(dateStr) : this.getTodayOrders();

        // Start with every product at 0
        const products = {};
        for (const p of allProducts) {
            products[p.name] = { name: p.name, qty: 0, total: 0, price: Number(p.price) || 0, category: p.category, position: p.position || 0 };
        }

        // Fill in actual sales
        for (const order of todayOrders) {
            for (const item of (order.items || [])) {
                const key = item.name;
                const qty = Number(item.quantity) || 0;
                const price = Number(item.price) || 0;
                if (!products[key]) {
                    products[key] = { name: item.name, qty: 0, total: 0, price, category: 'other', position: 999 };
                }
                products[key].qty += qty;
                products[key].total = this.roundMoney(products[key].total + qty * price);
            }
        }

        // Sort by category then position
        const catOrder = CATEGORIES.map(c => c.id);
        return Object.values(products).sort((a, b) => {
            const ci = catOrder.indexOf(a.category) - catOrder.indexOf(b.category);
            if (ci !== 0) return ci;
            return a.position - b.position;
        });
    },

    // ===== DAILY REVENUE LOG =====
    getDailyRevenueLogs() {
        return this._get('crispi_daily_revenue_logs') || [];
    },

    saveDailyRevenueLog(entry) {
        const logs = this.getDailyRevenueLogs();
        // Don't duplicate same date
        const exists = logs.find(l => l.date === entry.date);
        if (exists) {
            exists.total = entry.total;
            exists.orderCount = entry.orderCount;
        } else {
            logs.push(entry);
        }
        // Keep last 365 days
        if (logs.length > 365) logs.splice(0, logs.length - 365);
        this._set('crispi_daily_revenue_logs', logs);
        this._syncDailyLogToSupabase(entry);
    },

    async _syncDailyLogToSupabase(entry) {
        if (this.isOnline()) {
            try {
                await this._supabase.from('daily_revenue').upsert({
                    date: entry.date,
                    total: entry.total,
                    order_count: entry.orderCount,
                    closed_at: entry.closedAt
                }, { onConflict: 'date' });
            } catch (e) { console.error('Daily log sync failed:', e); }
        }
    },

    // ===== ORDERS =====
    getOrderNumber() {
        return this._get('crispi_order_number') || 1;
    },

    incrementOrderNumber() {
        const num = this.getOrderNumber() + 1;
        this._set('crispi_order_number', num);
        return num;
    },

    _writeOrders(orders) {
        // Keep ALL orders — only prune the oldest past-day orders if localStorage is actually full
        if (!this._set('crispi_orders', orders)) {
            const currentDay = this.getBusinessDateStr();
            while (orders.length > 0) {
                const idx = orders.findIndex(o => o && o.timestamp && this.getBusinessDateStr(o.timestamp) < currentDay);
                if (idx === -1) break;
                orders.splice(idx, 1);
                if (this._set('crispi_orders', orders)) break;
            }
        }
    },

    saveOrder(order) {
        const orders = this._get('crispi_orders') || [];
        orders.push(order);
        this._writeOrders(orders);
        this._syncOrderToSupabase(order);
    },

    // Create or update an order by id (used for live open-table orders so nothing is ever lost or double-counted)
    upsertOrder(order) {
        const orders = this._get('crispi_orders') || [];
        const idx = orders.findIndex(o => o && o.id === order.id);
        if (idx !== -1) {
            // Preserve admin deletion flag if the order was already voided
            if (orders[idx].deleted && !order.deleted) {
                return orders[idx];
            }
            orders[idx] = { ...orders[idx], ...order };
        } else {
            orders.push(order);
        }
        this._writeOrders(orders);
        this._syncOrderToSupabase(idx !== -1 ? orders[idx] : order);
        return idx !== -1 ? orders[idx] : order;
    },

    // Soft-delete an order locally (keeps it for the ANNULEES line on the night report) and sync to Supabase
    markOrderDeletedLocally(orderId) {
        const orders = this._get('crispi_orders') || [];
        const target = orders.find(o => o && o.id === orderId);
        if (target && !target.deleted) {
            target.deleted = true;
            target.deletedAt = new Date().toISOString();
            this._writeOrders(orders);
            this.softDeleteOrder(orderId);
            return true;
        }
        return false;
    },

    // ===== SOFT DELETE (mark as deleted, keep in DB) =====
    softDeleteOrder(orderId) {
        if (this.isOnline()) {
            this._supabase.from('orders')
                .update({ deleted: true, deleted_at: new Date().toISOString() })
                .eq('id', orderId)
                .then(() => console.log('Order soft-deleted in Supabase'))
                .catch(e => console.error('Soft delete sync failed:', e));
        } else {
            this._addToQueue({ type: 'soft_delete_order', data: { id: orderId, deleted_at: new Date().toISOString() } });
        }
    },

    // ===== OFFLINE QUEUE =====
    _getQueue() {
        return this._get('crispi_offline_queue') || [];
    },

    _saveQueue(queue) {
        this._set('crispi_offline_queue', queue);
    },

    _addToQueue(item) {
        const queue = this._getQueue();
        queue.push({ ...item, queued_at: new Date().toISOString() });
        this._saveQueue(queue);
        console.log('Added to offline queue:', item.type);
    },

    async processOfflineQueue() {
        if (!this.isOnline()) return;

        const queue = this._getQueue();
        if (queue.length === 0) return;

        console.log(`Processing ${queue.length} offline queue items...`);
        const failed = [];

        for (const item of queue) {
            try {
                switch (item.type) {
                    case 'save_order':
                        await this._supabase.from('orders').upsert({
                            id: item.data.id,
                            order_number: item.data.orderNumber,
                            items: item.data.items,
                            total: item.data.total,
                            server_name: item.data.serverName || '',
                            table_number: item.data.tableNumber || '',
                            created_at: item.data.timestamp
                        }, { onConflict: 'id' });
                        break;

                    case 'soft_delete_order':
                        await this._supabase.from('orders')
                            .update({ deleted: true, deleted_at: item.data.deleted_at })
                            .eq('id', item.data.id);
                        break;

                    case 'sync_revenue':
                        await this._supabase.from('revenue').upsert({
                            id: 'main',
                            total: item.data.total,
                            updated_at: new Date().toISOString()
                        }, { onConflict: 'id' });
                        break;

                    case 'sync_products':
                        await this._supabase.from('products').upsert(
                            item.data.map(p => ({
                                id: p.id, name: p.name, price: p.price,
                                category: p.category, image: p.image,
                                position: p.position, updated_at: new Date().toISOString()
                            })),
                            { onConflict: 'id' }
                        );
                        break;

                    default:
                        console.warn('Unknown queue item type:', item.type);
                }
            } catch (e) {
                console.error('Queue item failed:', item.type, e);
                failed.push(item);
            }
        }

        this._saveQueue(failed);
        if (failed.length === 0) {
            console.log('Offline queue fully processed');
        } else {
            console.log(`${failed.length} items still in queue`);
        }
    },

    // ===== AUTO-SYNC (twice per day: 12:00 and 22:00) =====
    _syncTimer: null,

    startAutoSync() {
        // Check every 5 minutes if it's time to sync
        this._syncTimer = setInterval(() => this._checkAutoSync(), 5 * 60 * 1000);
        // Also check immediately
        this._checkAutoSync();
    },

    _checkAutoSync() {
        if (!this.isOnline()) return;

        const now = new Date();
        const hour = now.getHours();
        const minute = now.getMinutes();
        const today = this._localDateStr(now);
        const lastSync = this._get('crispi_last_auto_sync') || '';

        // Sync at 12:00-12:04 or 22:00-22:04 (5-min window)
        const isSyncTime = (hour === 12 || hour === 22) && minute < 5;
        const syncKey = `${today}-${hour}`;

        if (isSyncTime && lastSync !== syncKey) {
            console.log('Auto-sync triggered at', now.toLocaleTimeString());
            this._set('crispi_last_auto_sync', syncKey);
            this.fullSync();
        }
    },

    async fullSync() {
        if (!this.isOnline()) return;

        console.log('Starting full sync...');
        try {
            // 1. Process any pending offline items
            await this.processOfflineQueue();

            // 2. Sync all local orders to Supabase
            const localOrders = this._get('crispi_orders') || [];
            if (localOrders.length > 0) {
                const batch = localOrders.map(o => ({
                    id: o.id,
                    order_number: o.orderNumber,
                    items: o.items,
                    total: o.total,
                    server_name: o.serverName || '',
                    table_number: o.tableNumber || '',
                    created_at: o.timestamp
                }));

                // Upsert in batches of 50
                for (let i = 0; i < batch.length; i += 50) {
                    const chunk = batch.slice(i, i + 50);
                    await this._supabase.from('orders').upsert(chunk, { onConflict: 'id' });
                }
            }

            // 3. Sync revenue
            await this._supabase.from('revenue').upsert({
                id: 'main',
                total: this.getRevenue(),
                updated_at: new Date().toISOString()
            }, { onConflict: 'id' });

            // 4. Sync products
            const products = this.getProducts();
            await this._supabase.from('products').upsert(
                products.map(p => ({
                    id: p.id, name: p.name, price: p.price,
                    category: p.category, image: p.image,
                    position: p.position, updated_at: new Date().toISOString()
                })),
                { onConflict: 'id' }
            );

            // 5. Log the sync
            await this._supabase.from('sync_log').insert({
                sync_type: 'full_auto',
                items_count: localOrders.length,
                synced_at: new Date().toISOString()
            });

            console.log('Full sync complete:', localOrders.length, 'orders');
        } catch (e) {
            console.error('Full sync failed:', e);
        }
    },

    // ===== SUPABASE SYNC (individual operations) =====
    async _syncProductsToSupabase(products) {
        if (this.isOnline()) {
            try {
                await this._supabase.from('products').upsert(
                    products.map(p => ({
                        id: p.id, name: p.name, price: p.price,
                        category: p.category, image: p.image,
                        position: p.position, updated_at: new Date().toISOString()
                    })),
                    { onConflict: 'id' }
                );
            } catch (e) { console.error('Product sync failed:', e); }
        } else {
            this._addToQueue({ type: 'sync_products', data: products });
        }
    },

    async _syncRevenueToSupabase(total) {
        if (this.isOnline()) {
            try {
                await this._supabase.from('revenue').upsert({
                    id: 'main',
                    total: total,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'id' });
            } catch (e) { console.error('Revenue sync failed:', e); }
        } else {
            this._addToQueue({ type: 'sync_revenue', data: { total } });
        }
    },

    async _syncOrderToSupabase(order) {
        if (this.isOnline()) {
            try {
                await this._supabase.from('orders').upsert({
                    id: order.id,
                    order_number: order.orderNumber,
                    items: order.items,
                    total: order.total,
                    server_name: order.serverName || '',
                    table_number: order.tableNumber || '',
                    created_at: order.timestamp
                }, { onConflict: 'id' });
            } catch (e) { console.error('Order sync failed:', e); }
        } else {
            this._addToQueue({ type: 'save_order', data: order });
        }
    },

    async syncFromSupabase() {
        if (!this.isOnline()) return;
        try {
            // NOTE: Do NOT overwrite local revenue — it is always recomputed
            // from local orders which are the source of truth.
            // Only sync products from Supabase.
            const { data: prodData } = await this._supabase
                .from('products')
                .select('*')
                .order('position');
            if (prodData && prodData.length > 0) {
                this._set('crispi_products', prodData);
            }
        } catch (e) { console.error('Sync from Supabase failed:', e); }
    }
};
