require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const Product = require('./models/Product');
const Supplier = require('./models/Supplier');
const User = require('./models/User');
const InventoryTransaction = require('./models/InventoryTransaction');
const { initialProducts } = require('./controllers/productController');
const { inMemorySuppliers } = require('./controllers/inventoryController');

const seedDatabase = async () => {
  const conn = await connectDB();
  if (!conn || mongoose.connection.readyState !== 1) {
    console.error('Could not connect to MongoDB. Check MONGO_URI in backend/.env');
    process.exit(1);
  }

  try {
    try {
      await Product.collection.dropIndex('title_text_author_text_publisher_text_isbn_text');
    } catch {
      // Index may not exist yet
    }
    await Product.syncIndexes();

    // 1. Seed initial products idempotently (upsert by slug / legacy _id)
    let createdProducts = 0;
    let existingProducts = 0;
    const seededProductDocs = [];

    for (const item of initialProducts) {
      const { _id: slug, ...fields } = item;
      let doc = await Product.findOne({ $or: [{ slug }, { title: fields.title }] });
      if (!doc) {
        doc = await Product.create({ ...fields, slug });
        createdProducts += 1;
      } else {
        if (!doc.slug) {
          doc.slug = slug;
          await doc.save();
        }
        existingProducts += 1;
      }
      seededProductDocs.push(doc);
    }

    // 2. Seed initial suppliers idempotently
    let createdSuppliers = 0;
    for (const sup of inMemorySuppliers) {
      const { _id, ...supFields } = sup;
      const found = await Supplier.findOne({ name: supFields.name });
      if (!found) {
        await Supplier.create(supFields);
        createdSuppliers += 1;
      }
    }

    // 3. Seed admin user from env if credentials are configured
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;
    let adminStatus = 'skipped (ADMIN_EMAIL/ADMIN_PASSWORD not set in .env)';
    if (adminEmail && adminPassword) {
      const existingAdmin = await User.findOne({ email: adminEmail.toLowerCase() });
      if (!existingAdmin) {
        await User.create({
          name: 'Sri Thirumala Store Admin',
          email: adminEmail.toLowerCase(),
          password: adminPassword,
          phone: '9949886640',
          role: 'admin'
        });
        adminStatus = `created (${adminEmail})`;
      } else {
        adminStatus = `already exists (${adminEmail})`;
      }
    }

    // 4. Seed opening inventory transactions if none exist yet
    let createdTxns = 0;
    const txnCount = await InventoryTransaction.countDocuments();
    if (txnCount === 0) {
      for (const p of seededProductDocs) {
        if ((p.stockQuantity || 0) > 0) {
          await InventoryTransaction.create({
            product: p._id,
            productIdString: p.slug || String(p._id),
            productTitle: p.title,
            type: 'INCOMING',
            quantity: p.stockQuantity,
            previousStock: 0,
            newStock: p.stockQuantity,
            supplierName: 'Opening Inventory Seed',
            reason: 'Initial catalog seed',
            performedBy: 'System Seed'
          });
          createdTxns += 1;
        }
      }
    }

    console.log('Seed completed:');
    console.log(`- Products: ${createdProducts} created, ${existingProducts} already present`);
    console.log(`- Suppliers: ${createdSuppliers} created`);
    console.log(`- Admin user: ${adminStatus}`);
    console.log(`- Opening inventory transactions: ${createdTxns} created`);
    await mongoose.connection.close();
    process.exit(0);
  } catch (error) {
    console.error('Seed failed:', error);
    await mongoose.connection.close();
    process.exit(1);
  }
};

seedDatabase();
