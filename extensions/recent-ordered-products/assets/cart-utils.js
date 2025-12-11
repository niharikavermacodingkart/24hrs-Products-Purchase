// Cart-Utils - FIXED VERSION WITH PROPER SYNC

(function() {
  // Initialize CartUtils if not exists
  if (!window.CartUtils) {
    window.CartUtils = {
      cart: null,
      cartItems: [],
      
      // Initialize
      init() {
        this.fetchCart();
      },
      
      // Fetch cart from Shopify
      async fetchCart() {
        try {
          const response = await fetch('/cart.js');
          if (response.ok) {
            this.cart = await response.json();
            this.cartItems = this.cart.items || [];
            console.log('✅ Cart fetched:', this.cartItems.length, 'items');
            return this.cart;
          }
        } catch (error) {
          console.error('Error fetching cart:', error);
        }
        return null;
      },
      
      // Get cart items
      getCartItems() {
        return this.cartItems;
      },
      
      // Find cart item by product ID
      findCartItemByProduct(productId) {
        if (!productId) return null;
        
        return this.cartItems.find(item => {
          const itemProductId = item.product_id ? item.product_id.toString() : '';
          const compareId = productId.toString().replace(/\D/g, '');
          const itemCompareId = itemProductId.replace(/\D/g, '');
          
          return itemCompareId === compareId;
        });
      },
      
      // Find cart item by variant ID
      findCartItemByVariant(variantId) {
        if (!variantId) return null;
        
        return this.cartItems.find(item => 
          item.variant_id && item.variant_id.toString() === variantId.toString()
        );
      },
      
      // Get product ID from handle
      getProductIdFromHandle(productHandle) {
        const productElement = document.querySelector(`[data-product-handle="${productHandle}"]`);
        if (productElement) {
          return productElement.dataset.productId || null;
        }
        
        const allProductCards = document.querySelectorAll('[data-product-handle]');
        for (const card of allProductCards) {
          if (card.dataset.productHandle === productHandle) {
            return card.dataset.productId || null;
          }
        }
        
        return null;
      },
      
      // Create add to cart button HTML
      createAddToCartButton(variantId, productHandle, options = {}) {
        const {
          label = 'Add to Cart',
          btnBg = '#000000',
          btnHoverBg = '#333333',
          btnTextColor = '#ffffff',
          btnRadius = 4,
          buttonStyle = 'fill'
        } = options;
        
        const style = buttonStyle === 'outline' 
          ? `border: 2px solid ${btnBg}; color: ${btnBg}; background: transparent;`
          : `background: ${btnBg}; color: ${btnTextColor}; border: none;`;
          
        const hoverStyle = buttonStyle === 'outline'
          ? `border-color: ${btnHoverBg}; color: ${btnHoverBg};`
          : `background: ${btnHoverBg};`;
        
        return `
          <button 
            class="add-to-cart-btn" 
            data-variant-id="${variantId || ''}"
            data-product-handle="${productHandle || ''}"
            style="${style} border-radius: ${btnRadius}px; padding: 10px 20px; cursor: pointer; transition: all 0.3s ease;"
            onmouseover="this.style.cssText += '${hoverStyle}'"
            onmouseout="this.style.cssText = '${style} border-radius: ${btnRadius}px; padding: 10px 20px; cursor: pointer; transition: all 0.3s ease;'"
          >
            ${label}
          </button>
        `;
      },
      
      // Create quantity controls HTML
      createQuantityControls(variantId, quantity, options = {}) {
        const {
          qtyBg = '#f5f5f5',
          borderColor = '#e0e0e0',
          btnBg = '#000000',
          btnRadius = 4
        } = options;
        
        return `
          <div class="quantity-controls" data-variant-id="${variantId}" 
            style="display: flex; align-items: center; gap: 8px;">
            <button class="quantity-btn minus" data-variant-id="${variantId}"
              style="width: 30px; height: 30px; border: 1px solid ${borderColor}; background: ${btnBg}; color: white; border-radius: ${btnRadius}px; cursor: pointer; display: flex; align-items: center; justify-content: center;">
              -
            </button>
            <span class="quantity-display" 
              style="min-width: 30px; text-align: center; padding: 5px 10px; background: ${qtyBg}; border-radius: ${btnRadius}px;">
              ${quantity}
            </span>
            <button class="quantity-btn plus" data-variant-id="${variantId}"
              style="width: 30px; height: 30px; border: 1px solid ${borderColor}; background: ${btnBg}; color: white; border-radius: ${btnRadius}px; cursor: pointer; display: flex; align-items: center; justify-content: center;">
              +
            </button>
          </div>
        `;
      },
      
      // Handle add to cart - FIXED VERSION
      async handleAddToCart(button, callback) {
        let variantId = button.dataset.variantId;
        const productHandle = button.dataset.productHandle;
        
        // Disable button to prevent double clicks
        button.disabled = true;
        const originalText = button.textContent;
        button.textContent = 'Adding...';
        
        try {
          // Get variant ID if not present
          if (!variantId && productHandle) {
            const response = await fetch(`/products/${productHandle}.js`);
            if (response.ok) {
              const product = await response.json();
              variantId = product.variants[0]?.id;
            }
          }
          
          if (!variantId) {
            console.error('No variant ID found');
            button.textContent = 'Error';
            setTimeout(() => {
              button.textContent = originalText;
              button.disabled = false;
            }, 1000);
            return null;
          }
          
          // Add to cart
          const response = await fetch('/cart/add.js', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              items: [{
                id: variantId,
                quantity: 1
              }]
            })
          });
          
          if (response.ok) {
            const result = await response.json();
            console.log('✅ Added to cart:', result);
            
            // 🔥 CRITICAL: Fetch fresh cart immediately
            await this.fetchCart();
            
            // Find the added item in fresh cart
            const cartItem = this.findCartItemByVariant(variantId);
            
            if (!cartItem) {
              console.error('❌ Item not found in cart after adding');
              button.textContent = originalText;
              button.disabled = false;
              return null;
            }
            
            console.log('✅ Cart item found:', cartItem);
            
            // Execute callback AFTER cart is fetched
            if (callback && typeof callback === 'function') {
              await callback(button, cartItem, variantId);
            }
            
            // Emit cart update event AFTER callback
            if (window.CartEvents) {
              window.CartEvents.emit('cartUpdated', {
                cart: this.cart,
                itemAdded: cartItem,
                variantId: variantId,
                action: 'add'
              });
            }
            
            return cartItem;
          } else {
            const error = await response.json();
            console.error('❌ Add to cart failed:', error);
            button.textContent = 'Error';
            setTimeout(() => {
              button.textContent = originalText;
              button.disabled = false;
            }, 1000);
          }
        } catch (error) {
          console.error('Error adding to cart:', error);
          button.textContent = 'Error';
          setTimeout(() => {
            button.textContent = originalText;
            button.disabled = false;
          }, 1000);
        }
        
        return null;
      },
      
      // Handle quantity change - FIXED VERSION
      async handleQuantityChange(button, callback) {
        const variantId = button.dataset.variantId;
        const isMinus = button.classList.contains('minus');
        const isPlus = button.classList.contains('plus');
        
        if (!variantId || (!isMinus && !isPlus)) {
          console.error('Invalid quantity button');
          return null;
        }
        
        // Disable buttons to prevent double clicks
        const controls = button.closest('.quantity-controls');
        const allButtons = controls.querySelectorAll('.quantity-btn');
        allButtons.forEach(btn => btn.disabled = true);
        
        try {
          const cartItem = this.findCartItemByVariant(variantId);
          if (!cartItem) {
            console.error('Cart item not found for variant:', variantId);
            allButtons.forEach(btn => btn.disabled = false);
            return null;
          }
          
          const currentQty = cartItem.quantity;
          const newQuantity = isMinus ? currentQty - 1 : currentQty + 1;
          
          if (newQuantity < 0) {
            allButtons.forEach(btn => btn.disabled = false);
            return null;
          }
          
          console.log(`🔄 Changing quantity from ${currentQty} to ${newQuantity}`);
          
          // Update cart
          const response = await fetch('/cart/change.js', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              id: variantId,
              quantity: newQuantity
            })
          });
          
          if (response.ok) {
            const result = await response.json();
            console.log('✅ Quantity updated:', result);
            
            // 🔥 CRITICAL: Fetch fresh cart immediately
            await this.fetchCart();
            
            // Get updated cart item (or null if quantity is 0)
            const updatedCartItem = this.findCartItemByVariant(variantId);
            
            console.log('✅ Updated cart item:', updatedCartItem);
            
            // Execute callback AFTER cart is fetched
            if (callback && typeof callback === 'function') {
              await callback(button, updatedCartItem, variantId, newQuantity);
            }
            
            // Emit cart update event AFTER callback
            if (window.CartEvents) {
              window.CartEvents.emit('cartUpdated', {
                cart: this.cart,
                itemChanged: updatedCartItem,
                variantId: variantId,
                quantity: newQuantity,
                action: newQuantity === 0 ? 'remove' : 'update'
              });
            }
            
            return updatedCartItem;
          } else {
            const error = await response.json();
            console.error('❌ Quantity update failed:', error);
            allButtons.forEach(btn => btn.disabled = false);
          }
        } catch (error) {
          console.error('Error updating cart quantity:', error);
          allButtons.forEach(btn => btn.disabled = false);
        }
        
        return null;
      }
    };
  }
  
  // Initialize CartEvents if not exists
  if (!window.CartEvents) {
    window.CartEvents = {
      listeners: [],
      
      subscribe(callback) {
        if (typeof callback === 'function') {
          this.listeners.push(callback);
          console.log('📢 Subscribed to cart events');
        }
      },
      
      unsubscribe(callback) {
        this.listeners = this.listeners.filter(cb => cb !== callback);
      },
      
      emit(eventType, data) {
        console.log(`📢 Cart Event: ${eventType}`, data);
        this.listeners.forEach(callback => {
          try {
            callback(eventType, data);
          } catch (error) {
            console.error('Cart event listener error:', error);
          }
        });
      }
    };
  }
  
  // Auto-initialize CartUtils when DOM is ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      if (window.CartUtils && typeof window.CartUtils.init === 'function') {
        window.CartUtils.init();
      }
    });
  } else {
    // DOM already loaded
    setTimeout(() => {
      if (window.CartUtils && typeof window.CartUtils.init === 'function') {
        window.CartUtils.init();
      }
    }, 100);
  }
})();

// Global helper functions for backward compatibility
window.getProductIdFromHandle = function(productHandle) {
  if (window.CartUtils && typeof window.CartUtils.getProductIdFromHandle === 'function') {
    return window.CartUtils.getProductIdFromHandle(productHandle);
  }
  return null;
};

// Listen to browser storage events for cross-tab sync
window.addEventListener('storage', function(event) {
  if (event.key === 'shopify_cart' || event.key === 'cart') {
    if (window.CartUtils) {
      window.CartUtils.fetchCart().then(() => {
        if (window.CartEvents) {
          window.CartEvents.emit('cartUpdated', {
            cart: window.CartUtils.cart,
            source: 'storageEvent'
          });
        }
      });
    }
  }
});