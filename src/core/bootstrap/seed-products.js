export async function seedProducts(ods) {
    const seeded = await ods.metaGet('seededProducts');
    if (seeded) return;
  
    const categories = ['Coffee', 'Tea', 'Pastry', 'Sandwich', 'Juice', 'Snack'];
    const products = [];
    let id = 1;
  
    for (let i = 0; i < 1200; i++) {
      const cat = categories[i % categories.length];
      const base = 50 + (i % 50) * 2;
  
      products.push({
        id: `P${id++}`,
        name: `${cat} Item ${i + 1}`,
        category: cat,
        price: parseFloat(base.toFixed(2)),
        options: {
          sizes: [
            { code: 'S', label: 'Small', priceDelta: 0 },
            { code: 'M', label: 'Medium', priceDelta: 10 },
            { code: 'L', label: 'Large', priceDelta: 20 },
          ],
          addons: [
            { code: 'xshot', label: 'Extra Shot', priceDelta: 15 },
            { code: 'caramel', label: 'Caramel', priceDelta: 12 },
            { code: 'almond', label: 'Almond Milk', priceDelta: 10 },
          ],
        },
        updatedAt: Date.now(),
        version: { clientId: ods.clientId, seq: i + 1 },
      });
    }
  
    await ods.putMany('products', products, { queueWrite: false });
    await ods.metaSet('seededProducts', true);
  }
  