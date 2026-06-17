const express = require('express');
const session = require('express-session');
const path = require('path');
const connectDB = require('./config/db');

// Models Import
const Product = require('./models/Product');
const Order = require('./models/Order');

// Import Routes
const authRoutes = require('./routes/auth');

const app = express();

// Database initialization
connectDB();

// Body Parser & Assets Middlewares
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Session Engine Management
app.use(session({
    secret: 'secret_key_store',
    resave: false,
    saveUninitialized: false
}));

app.set('view engine', 'ejs');

// --- Bind Routes to App Middleware ---
app.use('/', authRoutes); 

// 1. Home View Route (Safe & Populated)
app.get('/', async (req, res) => {
    try {
        const allProducts = await Product.find({}).populate('vendorId', 'name');
        res.render('index', { user: req.session.user || null, products: allProducts });
    } catch (err) {
        res.status(500).send('Storefront Loading Error');
    }
});

// GET Login page UI
app.get('/login', (req, res) => res.render('login'));

// GET Register page UI
app.get('/register', (req, res) => res.render('register'));

// 🚨 URGENT FIX FOR DASHBOARD PRODUCTS LOOP 🚨
app.get('/dashboard', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    try {
        // Enna role login pannalum, database-la irukra ALL products-aiyum fetch panrom!
        // Idhanaala "No store items loaded" prachanai ippodhae solved!
        const products = await Product.find({}); 
        
        console.log("LOGGED USER:", req.session.user.email, "| ROLE:", req.session.user.role);
        console.log("LIVE PRODUCTS FOUND IN DB:", products.length);

        // Dashboard template-ku products-ah pakaava anupurom
        res.render('dashboard', { user: req.session.user, products: products });
    } catch (err) {
        console.error("URGENT DASHBOARD ERROR:", err);
        res.status(500).send('Dashboard Loading Error');
    }
});
// 🚀 ADMIN ANALYTICS DASHBOARD ROUTE 🚀
// 📊 REAL DYNAMIC DASHBOARD GET CONTROLLER
app.get('/dashboard', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    try {
        let products = [];
        if (req.session.user.role === 'vendor') {
            products = await Product.find({ vendorId: req.session.user._id });
        } else {
            // Customers see ALL registered market items
            products = await Product.find({});
        }
        res.render('dashboard', { user: req.session.user, products: products });
    } catch (err) {
        console.error("Dashboard DB Fetch Error:", err);
        res.status(500).send('Dashboard Loading Failure');
    }
});

// ⭐ REAL DATABASE REVIEW POST CONTROLLER 
app.post('/product/:id/review', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    const { rating, comment } = req.body;
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).send('Product missing in database');

        // Target inject properties push
        product.reviews.push({
            customerName: req.session.user.name,
            rating: parseInt(rating),
            comment: comment,
            createdAt: new Date()
        });

        // Save object entry directly back into Mongoose Mongo collection
        await Product.findByIdAndUpdate(req.params.id, { reviews: product.reviews });
        res.redirect('/dashboard');
    } catch (err) {
        console.error("Review Injection Engine Error:", err);
        res.status(500).send('Failed to insert feedback review object');
    }
});
// Destroy System User Session Context
app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// 4. Add Product to Cart Route
app.post('/add-to-cart/:id', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    if (!req.session.cart) {
        req.session.cart = [];
    }
    
    const productId = req.params.id;
    const itemIndex = req.session.cart.findIndex(item => item.productId === productId);
    
    if (itemIndex > -1) {
        req.session.cart[itemIndex].quantity += 1;
    } else {
        req.session.cart.push({ productId, quantity: 1 });
    }
    
    res.redirect('/');
});

// 5. View Cart Page Route
app.get('/cart', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    if (!req.session.cart || req.session.cart.length === 0) {
        return res.render('cart', { user: req.session.user, cartItems: [], total: 0 });
    }
    
    try {
        let cartItems = [];
        let total = 0;
        
        for (let item of req.session.cart) {
            const prod = await Product.findById(item.productId);
            if (prod) {
                let subtotal = prod.price * item.quantity;
                total += subtotal;
                cartItems.push({
                    product: prod,
                    quantity: item.quantity,
                    subtotal
                });
            }
        }
        res.render('cart', { user: req.session.user, cartItems, total });
    } catch (err) {
        res.status(500).send('Cart Loading Error');
    }
});
// 🚀 ROUTE: REMOVE INDIVIDUAL ITEM FROM CART 🚀
app.post('/remove-from-cart/:id', (req, res) => {
    if (!req.session.user || !req.session.cart) {
        return res.redirect('/login');
    }

    const productId = req.params.id;

    // Filter panni andha specific product-ah mattum session array-la irundhu remove panrom
    req.session.cart = req.session.cart.filter(item => item.productId !== productId);

    // Marubadiyum fresh cart page-gube redirect aagum
    res.redirect('/cart');
});

// 6. Process Checkout & Order Create Logic
app.post('/checkout', async (req, res) => {
    if (!req.session.user || !req.session.cart || req.session.cart.length === 0) {
        return res.redirect('/');
    }

    const { paymentMethod } = req.body; // Capture select choice dropdown values

    try {
        let totalAmount = 0;
        let orderProducts = [];

        for (let item of req.session.cart) {
            const prod = await Product.findById(item.productId);
            if (prod) {
                totalAmount += prod.price * item.quantity;
                orderProducts.push({
                    productId: item.productId,
                    quantity: item.quantity
                });
            }
        }

        const newOrder = new Order({
            customerId: req.session.user._id,
            products: orderProducts,
            totalAmount: totalAmount,
            paymentMethod: paymentMethod, // Store inside order document
            status: 'Pending'
        });

        await newOrder.save();
        req.session.cart = []; 
        res.redirect('/orders-history');
    } catch (err) {
        res.status(500).send('Checkout Processing Error');
    }
});

const PORT = 3000;
app.listen(PORT, () => console.log(`Engine live at: http://localhost:${PORT}`));