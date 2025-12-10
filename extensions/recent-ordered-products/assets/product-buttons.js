document.addEventListener('click', async (e) => {
  if (e.target.matches('.add-to-cart-btn')) {
    const btn = e.target;
    const variantId = btn.dataset.variantId;
    const productEl = btn.closest('.recent-order-product, .product-card');
    btn.disabled = true;
    btn.textContent = 'Adding...';

    try {
      await fetch('/cart/add.js', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: [{ id: variantId, quantity: 1 }] }),
      });

      const cartRes = await fetch('/cart.js');
      const cart = await cartRes.json();
      const cartItem = cart.items.find(i => i.variant_id == variantId);

      if (cartItem) {
        const actionsDiv = productEl.querySelector('.product-actions');
        actionsDiv.innerHTML = `
          <div class="quantity-controls">
            <button class="quantity-btn minus" data-variant-id="${variantId}">-</button>
            <span class="quantity-display">${cartItem.quantity}</span>
            <button class="quantity-btn plus" data-variant-id="${variantId}">+</button>
          </div>
        `;
      }
    } catch (err) {
      console.error(err);
      btn.disabled = false;
      btn.textContent = 'Add to Cart';
    }
  }

  if (e.target.matches('.quantity-btn')) {
    const btn = e.target;
    const variantId = parseInt(btn.dataset.variantId);
    const qtyDisplay = btn.closest('.quantity-controls').querySelector('.quantity-display');
    let qty = parseInt(qtyDisplay.textContent);

    qty += btn.classList.contains('plus') ? 1 : -1;

    try {
      if (qty <= 0) {
        await fetch('/cart/change.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: variantId.toString(), quantity: 0 }),
        });
        const actionsDiv = btn.closest('.product-actions');
        actionsDiv.innerHTML = `<button class="add-to-cart-btn" data-variant-id="${variantId}">Add to Cart</button>`;
      } else {
        await fetch('/cart/change.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: variantId.toString(), quantity: qty }),
        });
        qtyDisplay.textContent = qty;
      }
    } catch (err) {
      console.error(err);
    }
  }
});
