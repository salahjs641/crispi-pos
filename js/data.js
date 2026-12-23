// js/data.js — Default product catalog from Crispi menus
// This data seeds localStorage on first load

const PLACEHOLDER_IMG = 'data:image/svg+xml,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">' +
    '<rect width="80" height="80" fill="#1c2a4a"/>' +
    '<text x="40" y="44" text-anchor="middle" fill="#a0a0b0" font-size="10" font-family="sans-serif">No image</text>' +
    '</svg>'
);

const CATEGORIES = [
    { id: 'chawarma', name: 'Chawarma' },
    { id: 'poulet', name: 'Poulet Croustillant' },
    { id: 'kefta-mix', name: 'Kefta & Mix' },
    { id: 'al-marsa', name: 'Poissons Al Marsa' },
    { id: 'boissons', name: 'Boissons' }
];

const DEFAULT_PRODUCTS = [
    // === CHAWARMA ===
    { id: 'cw-01', name: 'Sandwich Chawarma', price: 15, category: 'chawarma', image: 'img/products/cw-01.jpeg', position: 1 },
    { id: 'cw-02', name: 'Chawarma Pains', price: 20, category: 'chawarma', image: 'img/products/cw-02.jpeg', position: 2 },
    { id: 'cw-03', name: 'Chawarma Frites', price: 25, category: 'chawarma', image: 'img/products/cw-03.jpeg', position: 3 },
    { id: 'cw-04', name: 'Tacos Chawarma', price: 30, category: 'chawarma', image: 'img/products/cw-04.jpeg', position: 4 },
    { id: 'cw-05', name: 'Double Chawarma', price: 35, category: 'chawarma', image: 'img/products/cw-05.jpeg', position: 5 },
    { id: 'cw-06', name: 'Chawarma Sarouki', price: 45, category: 'chawarma', image: 'img/products/cw-06.jpeg', position: 6 },
    { id: 'cw-07', name: 'Chawarma Box', price: 30, category: 'chawarma', image: 'img/products/cw-07.jpeg', position: 7 },
    { id: 'cw-08', name: 'Chawarma Big Box', price: 45, category: 'chawarma', image: 'img/products/cw-08.jpeg', position: 8 },
    { id: 'cw-09', name: 'Chawarma Arabe', price: 35, category: 'chawarma', image: 'img/products/cw-09.jpeg', position: 9 },
    { id: 'cw-10', name: 'Plat Chawarma', price: 40, category: 'chawarma', image: 'img/products/cw-10.jpeg', position: 10 },
    { id: 'cw-11', name: 'Kebsa Chawarma', price: 40, category: 'chawarma', image: 'img/products/Kebsa chawarma.PNG', position: 11 },
    { id: 'cw-fr', name: 'Frites', price: 5, category: 'chawarma', image: 'img/products/bs-08.jpeg', position: 12 },
    { id: 'cw-eau', name: 'Eau', price: 6, category: 'chawarma', image: 'img/products/bs-06.jpg', position: 13 },
    { id: 'cw-sem', name: 'Semonade', price: 5, category: 'chawarma', image: 'img/products/bs-07.jpeg', position: 14 },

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
    { id: 'am-01', name: 'Al Marsa 250g', price: 40, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 1, description: '250 غرام' },
    { id: 'am-02', name: 'Al Marsa 500g', price: 70, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 2, description: '500 غرام' },
    { id: 'am-03', name: 'Al Marsa 750g', price: 100, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 3, description: '750 غرام' },
    { id: 'am-04', name: 'Al Marsa 1kg', price: 140, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 4, description: '1 كيلو' },
    { id: 'am-05', name: 'Al Marsa 1.25kg', price: 170, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 5, description: '1.25 كيلو' },
    { id: 'am-06', name: 'Al Marsa 1.5kg', price: 200, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 6, description: '1.5 كيلو' },
    { id: 'am-07', name: 'Al Marsa 1.75kg', price: 230, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 7, description: '1.75 كيلو' },
    { id: 'am-08', name: 'Al Marsa 2kg', price: 260, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 8, description: '2 كيلو' },
    { id: 'am-09', name: 'Al Marsa 2.25kg', price: 290, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 9, description: '2.25 كيلو' },
    { id: 'am-10', name: 'Al Marsa 2.5kg', price: 320, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 10, description: '2.5 كيلو' },
    { id: 'am-11', name: 'Al Marsa 3kg', price: 390, category: 'al-marsa', image: 'img/products/al-marsa.jpg', position: 11, description: '3 كيلو' },
    { id: 'am-12', name: 'Plat Calamar', price: 70, category: 'al-marsa', image: 'img/products/am-calamar.jpg', position: 12, description: 'بلا كالاميت' },
    { id: 'am-13', name: 'Plat Crevette', price: 70, category: 'al-marsa', image: 'img/products/am-crevette.jpg', position: 13, description: 'بلا كروفيت' },
    { id: 'am-14', name: 'Plat Friture', price: 60, category: 'al-marsa', image: 'img/products/am-friture.jpg', position: 14, description: 'بلا فروتوز' },
    { id: 'am-15', name: 'Mixte 500g', price: 80, category: 'al-marsa', image: 'img/products/am-mixte-500g.jpg', position: 15, description: 'مخلط 500 غرام' },
    { id: 'am-16', name: 'Mixte 1kg', price: 160, category: 'al-marsa', image: 'img/products/am-mixte-1kg.jpg', position: 16, description: 'مخلط كيلو' },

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
