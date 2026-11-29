const express = require('express');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

// Mot de passe administrateur (modifiable ici ou dans les variables d'environnement Render)
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Makeup2026!';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Création automatique des dossiers de stockage
const dataDir = path.join(__dirname, 'data');
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const dbFile = path.join(dataDir, 'products.json');
if (!fs.existsSync(dbFile)) fs.writeFileSync(dbFile, JSON.stringify([], null, 2));

// Configuration de l'upload d'images
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const uniqueName = Date.now() + '-' + Math.round(Math.random() * 1e9) + path.extname(file.originalname);
    cb(null, uniqueName);
  }
});
const upload = multer({ storage });

// Lecture et écriture de la base de données JSON
function readProducts() {
  try {
    return JSON.parse(fs.readFileSync(dbFile, 'utf8'));
  } catch (e) {
    return [];
  }
}

function writeProducts(products) {
  fs.writeFileSync(dbFile, JSON.stringify(products, null, 2));
}

// Vérification du mot de passe Admin
function checkAdmin(req, res, next) {
  const password = req.headers['x-admin-password'];
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Mot de passe administrateur incorrect.' });
  }
  next();
}

// --- ROUTES API ---

// 1. Liste des produits (Public)
app.get('/api/products', (req, res) => {
  res.json(readProducts());
});

// 2. Recherche d'un article par numéro LIVE (Public)
app.get('/api/live/:number', (req, res) => {
  const code = req.params.number.trim().toUpperCase();
  const products = readProducts();
  const found = products.find(p => p.liveNumber && p.liveNumber.toUpperCase() === code && p.stock > 0);
  if (!found) {
    return res.status(404).json({ error: 'Numéro de lot introuvable ou déjà vendu.' });
  }
  res.json(found);
});

// 3. Ajout d'un produit (Admin)
app.post('/api/products', checkAdmin, upload.single('image'), (req, res) => {
  const { name, price, mode, liveNumber, stock, stripeLink } = req.body;
  if (!name || !price || !req.file) {
    return res.status(400).json({ error: 'Le nom, le prix et la photo sont obligatoires.' });
  }

  const products = readProducts();
  const newProduct = {
    id: Date.now().toString(),
    name: name.trim(),
    price: parseFloat(price),
    mode: mode || 'boutique',
    liveNumber: liveNumber ? liveNumber.trim().toUpperCase() : '',
    stock: parseInt(stock, 10) || 1,
    stripeLink: stripeLink ? stripeLink.trim() : '',
    image: '/uploads/' + req.file.filename
  };

  products.unshift(newProduct);
  writeProducts(products);
  res.status(201).json(newProduct);
});

// 4. Suppression d'un produit (Admin)
app.delete('/api/products/:id', checkAdmin, (req, res) => {
  let products = readProducts();
  const target = products.find(p => p.id === req.params.id);
  if (!target) return res.status(404).json({ error: 'Produit introuvable.' });

  const imgPath = path.join(__dirname, 'public', target.image);
  if (fs.existsSync(imgPath)) {
    fs.unlinkSync(imgPath);
  }

  products = products.filter(p => p.id !== req.params.id);
  writeProducts(products);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Serveur Live Makeup actif sur le port ${PORT}`);
});
