const express = require('express');
const cors = require('cors');
require('dotenv').config();

const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static('uploads'));

app.get('/', (req, res) => {
    res.json({ message: 'DailyBakery API is running!' });
});

app.use('/api', routes);

app.listen(PORT, '0.0.0.0', () => {
    console.log(`DailyBakery API running on http://localhost:${PORT}`);
});