const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
    name: { type: String, required: true },
    price: { type: Number, required: true },
    description: { type: String, required: true },
    imageUrl: { type: String, default: 'https://via.placeholder.com/150' },
    vendorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviews: { type: Array, default: [] } // 🚀 Clean Array to hold review objects safely
});

module.exports = mongoose.model('Product', productSchema);