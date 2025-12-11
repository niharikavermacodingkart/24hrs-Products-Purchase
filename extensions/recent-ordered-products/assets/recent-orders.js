// FIXED JAVASCRIPT FOR RECENT ORDERS BLOCK
// Replace entire <script> section with this

document.addEventListener('DOMContentLoaded', function () {
  const sectionId = '{{ section.id }}';
  const blockElement = document.getElementById(`recent-orders-block-${sectionId}`);
  if (!blockElement) return;
  
  const loadingElement = blockElement.querySelector('.recent-orders-loading');
  const errorElement = blockElement.querySelector('.recent-orders-error');
  const contentElement = blockElement.querySelector('.recent-orders-content');
  const gridElement = blockElement.querySelector('.recent-orders-grid');
  const retryBtn = blockElement.querySelector('.retry-btn');

  const POLLING_INTERVAL = 5000;
  let pollingTimer = null;
  let lastProducts = [];
  let firstLoad = true;
  let isFetching = false;
  let isUpdating = false;

  const shopDomain = '{{ shop.permanent_domain }}';
  const tunnelUrl = 'https://cleaner-further-upgrades-applicable.trycloudflare.com';

  const productCache = new Map();
  const cacheDuration = 5 * 60 * 1000;

  // Helper: Get from cache or fetch
  async function getCachedProduct(handle) {
    const cached = productCache.get(handle);
    if (cached && (Date.now() - cached.timestamp) < cacheDuration) {
      return cached.data;
    }
    
    try {
      const response = await fetch(`/products/${handle}.js`);
      if (!response.ok) {
        if (response.status === 429) {
          console.warn('Rate limited, using stale cache');
          return cached ? cached.data : null;
        }
        return null;
      }
      const product = await response.json();
      productCache.set(handle, {
        data: product,
        timestamp: Date.now()
      });
      return product;
    } catch (error) {
      console.error('Error fetching product:', error);
      return cached ? cached.data : null;
    }
  }

  // Batch fetch variant IDs
  async function getVariantIdsForProducts(handles) {
    const results = {};
    const toFetch = [];
    
    for (const handle of handles) {
      const cached = productCache.get(handle);
      if (cached && (Date.now() - cached.timestamp) < cacheDuration) {
        results[handle] = cached.data?.variants?.[0]?.id || null;
      } else {
        toFetch.push(handle);
      }
    }
    
    for (const handle of toFetch) {
      if (results[handle] === undefined) {
        try {
          const product = await getCachedProduct(handle);
          results[handle] = product?.variants?.[0]?.id || null;
        } catch (error) {
          results[handle] = null;
        }
        await new Promise(resolve => setTimeout(resolve, 100));
      }
    }
    
    return results;
  }

  // Normalize product id
  function normalizeProductId(id) {
    if (!id && id !== 0) return null;
    const s = String(id);
    const gidMatch = s.match(/(?:Product\/)?(\d+)$/);
    return gidMatch ? gidMatch[1] : s;
  }

  // Find cart item
  function findCartItemByProductId(productId) {
    if (!productId || !window.CartUtils) return null;
    const normalized = normalizeProductId(productId);
    const items = window.CartUtils.getCartItems() || [];
    
    return items.find(item => {
      if (!item) return false;
      
      if (item.variant_id && String(item.variant_id) === String(productId)) return true;
      
      const itemProdId = item.product_id ? String(item.product_id) : '';
      if (itemProdId && normalized && itemProdId === String(normalized)) return true;
      
      return false;
    }) || null;
  }

  // Wait for CartUtils
  const waitForCartUtils = setInterval(() => {
    if (typeof window.CartUtils !== 'undefined' && window.CartEvents) {
      clearInterval(waitForCartUtils);
      startPolling();
      
      window.CartEvents.subscribe((eventType, data) => {
        console.log('🔔 Recent Orders received event:', eventType);
        if (eventType === 'cartUpdated') {
          // Small delay to ensure all callbacks are done
          setTimeout(() => updateProductDisplay(), 100);
        }
      });
    }
  }, 100);

  // Update product display
  function updateProductDisplay() {
    if (isUpdating || !window.CartUtils) {
      console.log('⏸️ Update skipped (already updating or CartUtils not ready)');
      return;
    }
    
    isUpdating = true;
    console.log('🔄 Starting updateProductDisplay for Recent Orders');
    
    try {
      const cartItems = window.CartUtils.getCartItems() || [];
      console.log('📦 Current cart:', cartItems.length, 'items');
      
      const productCards = blockElement.querySelectorAll('.recent-order-product');
      console.log('🎴 Found', productCards.length, 'product cards');
      
      productCards.forEach(card => {
        const productHandle = card.dataset.productHandle || '';
        const rawProductId = card.dataset.productId || '';
        const productId = rawProductId || productHandle;
        
        const cartItem = findCartItemByProductId(productId) || 
                        findCartItemByProductId(productHandle);
        const inCartQuantity = cartItem ? cartItem.quantity : 0;
        
        console.log(`🔍 Product ${productHandle}: qty=${inCartQuantity}`, cartItem);
        
        const actionsDiv = card.querySelector('.product-actions');
        if (!actionsDiv) return;
        
        const existingIndicator = card.querySelector('.in-cart-indicator');
        const hasQuantityControls = !!actionsDiv.querySelector('.quantity-controls');
        const hasAddToCartButton = !!actionsDiv.querySelector('.add-to-cart-btn');
        
        // Update indicator
        if (inCartQuantity > 0 && !existingIndicator) {
          card.insertAdjacentHTML('afterbegin', '<div class="in-cart-indicator">In Cart</div>');
        } else if (inCartQuantity === 0 && existingIndicator) {
          existingIndicator.remove();
        }
        
        // Update button state
        if (inCartQuantity > 0) {
          // Should show quantity controls
          if (!hasQuantityControls) {
            console.log(`✏️ Replacing Add to Cart with Quantity Controls for ${productHandle}`);
            const variantId = cartItem.variant_id || '';
            actionsDiv.innerHTML = window.CartUtils.createQuantityControls(
              variantId, inCartQuantity,
              {
                qtyBg: '{{ qty_bg }}',
                borderColor: '{{ card_border_color }}',
                btnBg: '{{ btn_bg }}',
                btnRadius: {{ btn_radius }}
              }
            );
          } else {
            // Just update quantity number
            const qtyDisplay = actionsDiv.querySelector('.quantity-display');
            if (qtyDisplay && parseInt(qtyDisplay.textContent) !== inCartQuantity) {
              console.log(`🔢 Updating quantity display: ${qtyDisplay.textContent} → ${inCartQuantity}`);
              qtyDisplay.textContent = inCartQuantity;
            }
          }
        } else {
          // Should show Add to Cart
          if (!hasAddToCartButton) {
            console.log(`✏️ Replacing Quantity Controls with Add to Cart for ${productHandle}`);
            const cached = productCache.get(productHandle);
            const variantId = cached?.data?.variants?.[0]?.id || '';
            
            actionsDiv.innerHTML = window.CartUtils.createAddToCartButton(
              variantId, productHandle,
              {
                label: 'Add to Cart',
                btnBg: '{{ btn_bg }}',
                btnHoverBg: '{{ btn_hover_bg }}',
                btnTextColor: '{{ btn_text_color }}',
                btnRadius: {{ btn_radius }},
                buttonStyle: '{{ button_style_type }}'
              }
            );
          }
        }
      });
      
      console.log('✅ Update complete for Recent Orders');
    } catch (err) {
      console.error('❌ updateProductDisplay error', err);
    } finally {
      isUpdating = false;
    }
  }

  // Display products
  async function displayProducts(products) {
    gridElement.innerHTML = '';

    if (!products.length) {
      gridElement.innerHTML = `
        <div style="grid-column: 1 / -1; text-align: center; padding: 60px 20px;">
          <p>No recent orders yet</p>
        </div>`;
      return;
    }

    await window.CartUtils.fetchCart();
    const cartItems = window.CartUtils.getCartItems() || [];

    const handles = products.map(p => {
      const product = p.node || p;
      return product.handle || '';
    }).filter(h => h);

    const variantMap = await getVariantIdsForProducts(handles);

    products.forEach(product => {
      const p = product.node || product;
      const rawId = p.id || '';
      const productId = normalizeProductId(rawId?.split ? rawId.split('/').pop() : rawId) || '';
      const title = p.title || 'Product';
      const price = p.priceRange?.minVariantPrice || { amount: '0.00', currencyCode: 'USD' };
      const vendor = p.vendor || '';
      const image = p.featuredImage?.url || '//cdn.shopify.com/s/assets/no-image-2048.gif';
      const productHandle = p.handle || '';

      const cartItem = findCartItemByProductId(productId) || findCartItemByProductId(productHandle);
      const inCartQuantity = cartItem ? cartItem.quantity : 0;
      const variantId = variantMap[productHandle] || '';

      const productEl = document.createElement('div');
      productEl.className = 'recent-order-product';
      productEl.dataset.productHandle = productHandle;
      if (productId) {
        productEl.dataset.productId = productId;
      }

      const actionsHtml = inCartQuantity > 0
        ? window.CartUtils.createQuantityControls(cartItem.variant_id, inCartQuantity, {
            qtyBg: '{{ qty_bg }}',
            borderColor: '{{ card_border_color }}',
            btnBg: '{{ btn_bg }}',
            btnRadius: {{ btn_radius }}
          })
        : window.CartUtils.createAddToCartButton(variantId, productHandle, {
            label: 'Add to Cart',
            btnBg: '{{ btn_bg }}',
            btnHoverBg: '{{ btn_hover_bg }}',
            btnTextColor: '{{ btn_text_color }}',
            btnRadius: {{ btn_radius }},
            buttonStyle: '{{ button_style_type }}'
          });

      productEl.innerHTML = `
        ${inCartQuantity > 0 ? '<div class="in-cart-indicator">In Cart</div>' : ''}
        <div class="product-image-container">
          <img src="${image}" alt="${title}" class="product-image" loading="lazy">
        </div>
        ${vendor ? `<div class="product-vendor">${vendor}</div>` : ''}
        <div class="product-title">${title}</div>
        <div class="product-price">${price.currencyCode} ${parseFloat(price.amount).toFixed(2)}</div>
        <div class="product-actions">
          ${actionsHtml}
        </div>`;
      gridElement.appendChild(productEl);
    });
  }

  // Fetch and display products
  async function fetchAndDisplayProducts() {
    if (isFetching) return;
    
    isFetching = true;
    
    try {
      if (firstLoad) {
        loadingElement.style.display = 'block';
        errorElement.style.display = 'none';
        contentElement.style.display = 'none';
      }

      const durationSetting = blockElement.dataset.duration || '';
      const timestamp = new Date().getTime();
      const apiUrl = `${tunnelUrl}/app/storefront/orders/json?shop=${encodeURIComponent(shopDomain)}&duration=${durationSetting}&_=${timestamp}`;

      let response;
      let retries = 3;
      
      for (let i = 0; i < retries; i++) {
        try {
          response = await fetch(apiUrl);
          if (response.status === 429) {
            if (i < retries - 1) {
              const delay = Math.pow(2, i) * 1000;
              await new Promise(resolve => setTimeout(resolve, delay));
              continue;
            }
          }
          break;
        } catch (error) {
          if (i === retries - 1) throw error;
          await new Promise(resolve => setTimeout(resolve, 1000 * (i + 1)));
        }
      }

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      const data = await response.json();
      if (!data.success) throw new Error(data.error || 'API Error');

      const products = data.products || [];

      const currentProductIds = products.map((p) => (p.node?.id || p.id || '')).join(',');
      const lastProductIds = lastProducts.map((p) => (p.node?.id || p.id || '')).join(',');
      
      if (currentProductIds !== lastProductIds) {
        await displayProducts(products);
        lastProducts = products;
      } else {
        updateProductDisplay();
      }

      if (firstLoad) {
        loadingElement.style.display = 'none';
        contentElement.style.display = 'block';
        firstLoad = false;
      }
    } catch (error) {
      console.error('❌ Error fetching products:', error);
      if (firstLoad) {
        showError('Could not load recent orders');
        loadingElement.style.display = 'none';
      }
    } finally {
      isFetching = false;
    }
  }

  // Event delegation - NO CART EMIT HERE
  gridElement.addEventListener('click', async (e) => {
    // Add to cart
    if (e.target.matches('.add-to-cart-btn')) {
      const button = e.target;
      const productCard = button.closest('.recent-order-product');
      const handle = button.dataset.productHandle || productCard?.dataset?.productHandle || '';

      let variantId = button.dataset.variantId;
      if (!variantId || variantId === '') {
        const product = await getCachedProduct(handle);
        variantId = product?.variants?.[0]?.id || '';
        if (variantId) button.dataset.variantId = variantId;
      }

      // CartUtils.handleAddToCart will handle cart fetch and emit event
      await window.CartUtils.handleAddToCart(button, async (btn, cartItem, variantId) => {
        console.log('✅ Add to cart callback - cart already fetched');
        
        // Just update THIS product card's UI
        const actionsDiv = btn.closest('.product-actions');
        actionsDiv.innerHTML = window.CartUtils.createQuantityControls(
          variantId, cartItem.quantity,
          {
            qtyBg: '{{ qty_bg }}',
            borderColor: '{{ card_border_color }}',
            btnBg: '{{ btn_bg }}',
            btnRadius: {{ btn_radius }}
          }
        );

        if (!productCard.querySelector('.in-cart-indicator')) {
          productCard.insertAdjacentHTML('afterbegin', '<div class="in-cart-indicator">In Cart</div>');
        }
        
        // CartUtils will emit event, updateProductDisplay will handle all other products
      });
    }

    // Quantity change
    if (e.target.matches('.quantity-btn')) {
      const button = e.target;
      const productCard = button.closest('.recent-order-product');

      // CartUtils.handleQuantityChange will handle cart fetch and emit event
      await window.CartUtils.handleQuantityChange(button, async (btn, cartItem, variantId, qty) => {
        console.log('✅ Quantity change callback - cart already fetched, qty:', qty);
        
        // Just update THIS product card's UI
        const actionsDiv = btn.closest('.product-actions');
        
        if (qty === 0) {
          const productHandle = productCard.dataset.productHandle || '';
          
          actionsDiv.innerHTML = window.CartUtils.createAddToCartButton(
            variantId || '', productHandle,
            {
              label: 'Add to Cart',
              btnBg: '{{ btn_bg }}',
              btnHoverBg: '{{ btn_hover_bg }}',
              btnTextColor: '{{ btn_text_color }}',
              btnRadius: {{ btn_radius }},
              buttonStyle: '{{ button_style_type }}'
            }
          );

          const indicator = productCard.querySelector('.in-cart-indicator');
          if (indicator) indicator.remove();
        } else {
          actionsDiv.innerHTML = window.CartUtils.createQuantityControls(
            variantId, qty,
            {
              qtyBg: '{{ qty_bg }}',
              borderColor: '{{ card_border_color }}',
              btnBg: '{{ btn_bg }}',
              btnRadius: {{ btn_radius }}
            }
          );

          if (!productCard.querySelector('.in-cart-indicator')) {
            productCard.insertAdjacentHTML('afterbegin', '<div class="in-cart-indicator">In Cart</div>');
          }
        }
        
        // CartUtils will emit event, updateProductDisplay will handle all other products
      });
    }
  });

  function showError(message) {
    if (!errorElement) return;
    errorElement.style.display = 'block';
    errorElement.querySelector('p').textContent = message;
  }

  retryBtn?.addEventListener('click', () => {
    errorElement.style.display = 'none';
    loadingElement.style.display = 'block';
    fetchAndDisplayProducts();
  });

  async function startPolling() {
    await window.CartUtils.fetchCart();
    await fetchAndDisplayProducts();
    setTimeout(() => {
      pollingTimer = setInterval(fetchAndDisplayProducts, POLLING_INTERVAL);
    }, 2000);
  }

  function stopPolling() {
    if (pollingTimer) clearInterval(pollingTimer);
  }

  window.addEventListener('beforeunload', stopPolling);
});