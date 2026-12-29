// js/data.js — Default product catalog from Crispi menus
// This data seeds localStorage on first load

const PLACEHOLDER_IMG = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">' +
    '<rect width="80" height="80" fill="#1c2a4a"/>' +
    '<text x="40" y="44" text-anchor="middle" fill="#a0a0b0" font-size="10" font-family="sans-serif">No image</text>' +
    '</svg>'
);

const CATEGORIES = [
    { id: 'poulet', name: 'Poulet Croustillant' },
    { id: 'kefta-mix', name: 'Kefta & Mix' },
    { id: 'al-marsa', name: 'Poissons Al Marsa' },
    { id: 'boissons', name: 'Boissons' }
];

const DEFAULT_PRODUCTS = [
    // === KEFTA & MIX ===
    { id: 'km-01', name: 'Sandwich Kefta', price: 30, category: 'kefta-mix', image: 'img/products/Sandwich kefta.PNG', position: 1 },
    { id: 'km-02', name: 'Tacos Kefta', price: 30, category: 'kefta-mix', image: 'img/products/Tacos kefta.PNG', position: 2 },
    { id: 'km-03', name: 'Sandwich Mix', price: 30, category: 'kefta-mix', image: 'img/products/Sandwich mix.PNG', position: 3 },
    { id: 'km-04', name: 'Tacos Mix', price: 30, category: 'kefta-mix', image: 'img/products/Tacos mix.PNG', position: 4 },
    { id: 'km-05', name: 'Cheese Burger', price: 30, category: 'kefta-mix', image: 'img/products/Cheese burger.PNG', position: 5 },
    { id: 'km-fr', name: 'Frites', price: 5, category: 'kefta-mix', image: 'img/products/bs-08.jpeg', position: 6 },
    { id: 'km-eau', name: 'Eau', price: 6, category: 'kefta-mix', image: 'img/products/bs-06.jpg', position: 7 },
    { id: 'km-sem', name: 'Semonade', price: 5, category: 'kefta-mix', image: 'img/products/bs-07.jpeg', position: 8 },

    // === POULET CROUSTILLANT ===
    { id: 'pk-02', name: 'Chicken Sandwich (sans frites)', price: 15, category: 'poulet', image: 'img/products/pk-02.jpeg', position: 1 },
    { id: 'pk-03', name: 'Chicken Sandwich', price: 20, category: 'poulet', image: 'img/products/pk-03.jpeg', position: 2 },
    { id: 'pk-04', name: 'Chicken Special', price: 28, category: 'poulet', image: 'img/products/pk-04.jpeg', position: 3 },
    { id: 'pk-05', name: 'Chicken Tacos', price: 25, category: 'poulet', image: 'img/products/pk-05.jpeg', position: 4 },
    { id: 'pk-06', name: 'Chicken Burger', price: 23, category: 'poulet', image: 'img/products/pk-06.jpeg', position: 5 },
    { id: 'pk-07', name: 'Tacos Royale', price: 45, category: 'poulet', image: 'img/products/pk-07.jpeg', position: 6 },
    { id: 'pk-08', name: 'Chicken Box', price: 30, category: 'poulet', image: 'img/products/pk-08.jpeg', position: 7 },
    { id: 'pk-09', name: 'Big Chicken Box', price: 45, category: 'poulet', image: 'img/products/pk-09.jpeg', position: 8 },
    { id: 'pk-10', name: 'Plat Chicken', price: 30, category: 'poulet', image: 'img/products/pk-10.jpeg', position: 9 },
    { id: 'pk-11', name: 'Kebesa Crispy', price: 40, category: 'poulet', image: 'img/products/Kebesa Crispy.PNG', position: 10 },
    { id: 'pk-fr', name: 'Frites', price: 5, category: 'poulet', image: 'img/products/bs-08.jpeg', position: 11 },
    { id: 'pk-eau', name: 'Eau', price: 6, category: 'poulet', image: 'img/products/bs-06.jpg', position: 12 },
    { id: 'pk-sem', name: 'Semonade', price: 5, category: 'poulet', image: 'img/products/bs-07.jpeg', position: 13 },

    // === POISSONS AL MARSA (المرسى) ===
    { id: 'am-09', name: 'Al Marsa 2.25kg', price: 290, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 1, description: '2.25 كيلو' },
    { id: 'am-10', name: 'Al Marsa 2.5kg', price: 320, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 2, description: '2.5 كيلو' },
    { id: 'am-12', name: 'Plat Calamar', price: 70, category: 'al-marsa', image: 'img/products/am-calamar.jpg', position: 3, description: 'بلا كالاميت' },
    { id: 'am-13', name: 'Plat Crevette', price: 70, category: 'al-marsa', image: 'img/products/am-crevette.jpg', position: 4, description: 'بلا كروفيت' },
    { id: 'am-14', name: 'Plat Friture', price: 60, category: 'al-marsa', image: 'img/products/am-friture.jpg', position: 5, description: 'بلا فروتوز' },
    { id: 'am-15', name: 'Mixte 500g', price: 80, category: 'al-marsa', image: 'img/products/am-mixte-500g.jpg', position: 6, description: 'مخلط 500 غرام' },
    { id: 'am-16', name: 'Mixte 1kg', price: 160, category: 'al-marsa', image: 'img/products/am-mixte-1kg.jpg', position: 7, description: 'مخلط كيلو' },

    // === BOISSONS ===
    { id: 'bs-01', name: 'Jus d\'Orange', price: 14, category: 'boissons', image: 'img/products/bs-01.jpg', position: 1 },
    { id: 'bs-02', name: 'Panache', price: 10, category: 'boissons', image: 'img/products/bs-02.jpg', position: 2 },
    { id: 'bs-03', name: 'Jus Avocat', price: 10, category: 'boissons', image: 'img/products/bs-03.jpg', position: 3 },
    { id: 'bs-04', name: 'Jus Banane', price: 10, category: 'boissons', image: 'img/products/bs-04.jpg', position: 4 },
    { id: 'bs-05', name: 'Jus Fraise', price: 10, category: 'boissons', image: 'img/products/bs-05.jpg', position: 5 },
    { id: 'bs-06', name: 'Eau', price: 6, category: 'boissons', image: 'img/products/bs-06.jpg', position: 6 },
    { id: 'bs-07', name: 'Semonade', price: 5, category: 'boissons', image: 'img/products/bs-07.jpeg', position: 7 },
    { id: 'bs-08', name: 'Frites', price: 5, category: 'boissons', image: 'img/products/bs-08.jpeg', position: 8 }
];
