const Order = require('../models/Order');
const Product = require('../models/Product');
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const User = require('../models/User');

// Register Process
router.post('/register', async (req, res) => {
    const { name, email, password, role } = req.body;
    try {
        let user = await User.findOne({ email });
        if (user) return res.send('User already exists');

        const hashedPassword = await bcrypt.hash(password, 10);
        user = new User({ name, email, password: hashedPassword, role });
        await user.save();
        res.redirect('/login');
    } catch (err) {
        res.status(500).send('Registration Error');
    }
});

// Login Process
router.post('/login', async (req, res) => {
    const { email, password } = req.body;
    try {
        const user = await User.findOne({ email });
        if (!user) return res.send('User Not Found');

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.send('Invalid Password');

        req.session.user = user;
        res.redirect('/dashboard');
    } catch (err) {
        res.status(500).send('Login Error');
    }
});

// 1. Get Vendor Dashboard with his products
router.get('/dashboard', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    try {
        let products = [];
        if (req.session.user.role === 'vendor') {
            // Andha specific vendor add panna products mattum edukrom
            products = await Product.find({ vendorId: req.session.user._id });
        }
        res.render('dashboard', { user: req.session.user, products });
    } catch (err) {
        res.status(500).send('Dashboard Error');
    }
});

// 2. Handle Add New Product Form Submission
// 🚨 VENDOR PRODUCT ADD ROUTE (CRASH-PROOF FIXED) 🚨
router.post('/add-product', async (req, res) => {
    // Session check security layer
    if (!req.session.user || req.session.user.role !== 'vendor') {
        return res.status(401).send('Unauthorized Action: Vendors Only');
    }

    const { name, price, description, imageUrl } = req.body;

    try {
        // 🚨 CRITICAL FIX: Session-ல இருக்குற Vendor ID-ஐ இங்க கட்டாயம் inject பண்ணனும்!
        const newProduct = new Product({
            name: name,
            price: Number(price),
            description: description,
            imageUrl: imageUrl || 'https://via.placeholder.com/150',
            vendorId: req.session.user._id // Binding the logged-in vendor's ID
        });

        await newProduct.save();
        console.log("🚀 SUCCESS: New product injected into MongoDB database!");
        
        // Product add ஆன உடனே fresh-ஆ dashboard-க்கு கூட்டிட்டு போகும்
        res.redirect('/dashboard');
    } catch (err) {
        console.error("PRODUCT ADDING ENGINE CRASHED:", err);
        res.status(500).send('Failed to publish product into DB');
    }
});
 // Reference check top layer-la strict-ah irukanum

// 🚀 VENDOR STATUS UPDATE ROUTE CONTROLLER 🚀
router.post('/update-order-status/:id', async (req, res) => {
    if (!req.session.user || req.session.user.role !== 'vendor') {
        return res.status(401).send('Unauthorized Action');
    }

    const orderId = req.params.id;
    const { status } = req.body; // Dropdown select-la irundhu varra 'Shipped' or 'Delivered' val

    try {
        await Order.findByIdAndUpdate(orderId, { status: status });
        res.redirect('/orders-history'); // Update aana udanae fresh list track layout load aagum
    } catch (err) {
        res.status(500).send('Failed to update order status');
    }
});
// 🚀 ADD REVIEW ROUTE 🚀
router.post('/product/:id/review', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    
    const { rating, comment } = req.body;
    try {
        const product = await Product.findById(req.params.id);
        if (!product) return res.status(404).send('Product not found');

        product.reviews.push({
            customerId: req.session.user._id,
            customerName: req.session.user.name,
            rating: parseInt(rating),
            comment: comment
        });

        await product.save();
        res.redirect('/dashboard'); // dynamic redirect back
    } catch (err) {
        res.status(500).send('Error adding review');
    }
});
// 🚀 ORDERS HISTORY FETCH ROUTE 🚀
router.get('/orders-history', async (req, res) => {
    if (!req.session.user) return res.redirect('/login');

    try {
        let orders = [];
        if (req.session.user.role === 'vendor') {
            // Vendor account-na avangaloda products list ulla orders mattum details fetch aagum
            orders = await Order.find({})
                .populate('customerId', 'name')
                .populate('products.productId');
        } else {
            // Customer account-na avanga panna order history mattum kaatum
            orders = await Order.find({ customerId: req.session.user._id })
                .populate('products.productId');
        }

        // Views folder-la irukra orders.ejs template-ah render panrom
        res.render('orders', { user: req.session.user, orders: orders });
    } catch (err) {
        console.error("ORDERS FETCH ERROR:", err);
        res.status(500).send('Error loading order history');
    }
});

module.exports = router;