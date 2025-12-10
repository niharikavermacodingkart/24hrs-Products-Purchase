// CartUtils with Event System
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
        return this.cartItems.find(item => {
          // Compare product IDs - adjust based on your ID format
          const itemProductId = item.product_id ? item.product_id.toString() : '';
          return itemProductId === productId.toString();
        });
      },
      
      // Find cart item by variant ID
      findCartItemByVariant(variantId) {
        return this.cartItems.find(item => 
          item.variant_id && item.variant_id.toString() === variantId.toString()
        );
      },
      
      // Get product ID from handle
      getProductIdFromHandle(productHandle) {
        // Find product element by handle
        const productElement = document.querySelector(`[data-product-handle="${productHandle}"]`);
        if (productElement) {
          return productElement.dataset.productId || null;
        }
        
        // Alternative: Check all product cards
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
      
      // Handle add to cart
      async handleAddToCart(button, callback) {
        const variantId = button.dataset.variantId;
        const productHandle = button.dataset.productHandle;
        
        if (!variantId && productHandle) {
          // If no variant ID, get first variant
          const productId = this.getProductIdFromHandle(productHandle);
          if (productId) {
            // Fetch product to get first variant
            // This is a simplified version - you might need to adjust
            const response = await fetch(`/products/${productHandle}.js`);
            if (response.ok) {
              const product = await response.json();
              variantId = product.variants[0]?.id;
            }
          }
        }
        
        if (!variantId) {
          console.error('No variant ID found');
          return;
        }
        
        // Add to cart
        try {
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
            const cart = await response.json();
            this.cart = cart;
            this.cartItems = cart.items || [];
            
            // Find the added item
            const cartItem = this.findCartItemByVariant(variantId);
            
            // Emit cart update event
            if (window.CartEvents) {
              window.CartEvents.emit('cartUpdated', {
                cart: this.cart,
                itemAdded: cartItem,
                variantId: variantId
              });
            }
            
            // Execute callback if provided
            if (callback && typeof callback === 'function') {
              callback(button, cartItem, variantId);
            }
            
            return cartItem;
          }
        } catch (error) {
          console.error('Error adding to cart:', error);
        }
        
        return null;
      },
      
      // Handle quantity change
      async handleQuantityChange(button, callback) {
        const variantId = button.dataset.variantId;
        const isMinus = button.classList.contains('minus');
        const isPlus = button.classList.contains('plus');
        
        if (!variantId || (!isMinus && !isPlus)) {
          return;
        }
        
        const cartItem = this.findCartItemByVariant(variantId);
        if (!cartItem) {
          console.error('Cart item not found');
          return;
        }
        
        const currentQty = cartItem.quantity;
        const newQuantity = isMinus ? currentQty - 1 : currentQty + 1;
        
        if (newQuantity < 0) return;
        
        // Update cart
        try {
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
            const cart = await response.json();
            this.cart = cart;
            this.cartItems = cart.items || [];
            
            // Get updated cart item
            const updatedCartItem = this.findCartItemByVariant(variantId);
            
            // Emit cart update event
            if (window.CartEvents) {
              window.CartEvents.emit('cartUpdated', {
                cart: this.cart,
                itemChanged: updatedCartItem,
                variantId: variantId,
                quantity: newQuantity
              });
            }
            
            // Execute callback if provided
            if (callback && typeof callback === 'function') {
              callback(button, updatedCartItem, variantId, newQuantity);
            }
            
            return updatedCartItem;
          }
        } catch (error) {
          console.error('Error updating cart quantity:', error);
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
        }
      },
      
      unsubscribe(callback) {
        this.listeners = this.listeners.filter(cb => cb !== callback);
      },
      
      emit(eventType, data) {
        // console.log(`📢 Cart Event: ${eventType}`, data);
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
  document.addEventListener('DOMContentLoaded', function() {
    if (window.CartUtils && typeof window.CartUtils.init === 'function') {
      window.CartUtils.init();
    }
  });
  
  // Also initialize if script loads after DOMContentLoaded
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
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

// Listen to Shopify cart updates (if using AJAX cart)
if (typeof Shopify !== 'undefined') {
  document.addEventListener('ajaxCart.afterCartLoad', function(event) {
    if (window.CartUtils) {
      window.CartUtils.fetchCart().then(() => {
        if (window.CartEvents) {
          window.CartEvents.emit('cartUpdated', {
            cart: window.CartUtils.cart,
            source: 'shopifyAjaxCart'
          });
        }
      });
    }
  });
}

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