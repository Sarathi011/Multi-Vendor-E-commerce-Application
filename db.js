const mongoose = require('mongoose');

const connectDB = async () => {
    try {
        // Local database name 'ecommerce_db'
        await mongoose.connect('mongodb://localhost:27017/ecommerce_db?directConnection=true');
        console.log('MongoDB Connected Successfully...');
    } catch (err) {
        console.error('Database connection failed:', err.message);
        process.exit(1);
    }
};

module.exports = connectDB;