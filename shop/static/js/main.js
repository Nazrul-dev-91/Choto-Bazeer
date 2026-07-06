/**
 * AuraMarket - Sleek Slate & Minimal Gold Client Logic
 * Handles Cart, 3D Card Tilt, Language Switcher, and Checkout AJAX
 */

let cart = JSON.parse(localStorage.getItem('auramarket_cart') || '[]');
let wishlist = JSON.parse(localStorage.getItem('auramarket_wishlist') || '[]');
let currentPaymentMethod = 'cod';

document.addEventListener('DOMContentLoaded', () => {
    updateCartUI();
    updateWishlistUI();
    init3DTilt();
    initLucideIcons();
});

// Initialize Lucide Icons if available
function initLucideIcons() {
    if (window.lucide) {
        window.lucide.createIcons();
    }
}

// ------------------------------------
// 3D Tilt Effect for Product Cards
// ------------------------------------
function init3DTilt() {
    const cards = document.querySelectorAll('.card-perspective');
    cards.forEach(wrapper => {
        const card = wrapper.querySelector('.product-card-3d');
        if (!card) return;

        wrapper.addEventListener('mousemove', (e) => {
            const rect = wrapper.getBoundingClientRect();
            const x = (e.clientX - rect.left) / rect.width - 0.5;
            const y = (e.clientY - rect.top) / rect.height - 0.5;

            const rotateX = -y * 14;
            const rotateY = x * 14;
            const shadowX = -x * 15;
            const shadowY = -y * 15;

            card.style.transform = `rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.02, 1.02, 1.02)`;
            card.style.boxShadow = `${shadowX}px ${shadowY}px 25px rgba(0, 0, 0, 0.12), 0 8px 16px rgba(0, 0, 0, 0.06)`;
        });

        wrapper.addEventListener('mouseleave', () => {
            card.style.transform = 'rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';
            card.style.boxShadow = '0 1px 3px rgba(0,0,0,0.05)';
        });
    });
}

// ------------------------------------
// Toast Notification Engine
// ------------------------------------
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `pointer-events-auto flex items-center space-x-3 px-4 py-3 rounded-2xl shadow-2xl border text-xs font-semibold transform transition-all duration-300 translate-y-2 opacity-0 ${
        type === 'success' ? 'bg-slate-900 text-slate-100 border-amber-500/30 ring-1 ring-amber-500/20' :
        type === 'error' ? 'bg-rose-950 text-rose-100 border-rose-800' :
        'bg-slate-800 text-slate-100 border-slate-700'
    }`;

    const icon = type === 'success' ? '<i data-lucide="check-circle-2" class="w-4 h-4 text-amber-400 shrink-0"></i>' :
                 type === 'error' ? '<i data-lucide="alert-circle" class="w-4 h-4 text-rose-400 shrink-0"></i>' :
                 '<i data-lucide="info" class="w-4 h-4 text-amber-300 shrink-0"></i>';

    toast.innerHTML = `${icon}<span>${message}</span>`;
    container.appendChild(toast);
    initLucideIcons();

    requestAnimationFrame(() => {
        toast.classList.remove('translate-y-2', 'opacity-0');
    });

    setTimeout(() => {
        toast.classList.add('translate-y-2', 'opacity-0');
        setTimeout(() => toast.remove(), 300);
    }, 3200);
}

// ------------------------------------
// Shopping Cart Operations
// ------------------------------------
function addToCart(productId, name, price, image, maxStock) {
    const existing = cart.find(item => item.id === productId);
    if (existing) {
        if (existing.quantity < maxStock) {
            existing.quantity += 1;
            showToast(`Updated quantity for "${name}" (${existing.quantity})`, 'success');
        } else {
            showToast(`Maximum stock limit (${maxStock}) reached for this item.`, 'error');
            return;
        }
    } else {
        cart.push({
            id: productId,
            name: name,
            price: price,
            image: image,
            quantity: 1,
            maxStock: maxStock
        });
        showToast(`Added "${name}" to cart!`, 'success');
    }

    saveCart();
    openCartDrawer();
}

function updateCartQuantity(productId, newQty) {
    const item = cart.find(i => i.id === productId);
    if (item) {
        item.quantity = Math.min(item.maxStock, Math.max(1, parseInt(newQty)));
        saveCart();
        showToast(`Cart quantity updated`, 'info');
    }
}

function removeFromCart(productId) {
    const item = cart.find(i => i.id === productId);
    if (item) {
        showToast(`Removed "${item.name}" from cart`, 'info');
    }
    cart = cart.filter(item => item.id !== productId);
    saveCart();
}

function saveCart() {
    localStorage.setItem('auramarket_cart', JSON.stringify(cart));
    updateCartUI();
}

function updateCartUI() {
    const countBadge = document.getElementById('cart-count-badge');
    const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);

    if (countBadge) {
        countBadge.innerText = totalItems;
        countBadge.style.display = totalItems > 0 ? 'inline-block' : 'none';
    }

    renderCartItems();
}

function renderCartItems() {
    const container = document.getElementById('cart-items-container');
    const totalDisplay = document.getElementById('cart-total-display');
    const checkoutBtn = document.getElementById('cart-checkout-submit-btn');

    if (!container) return;

    if (cart.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-20 text-center">
                <div class="p-4 bg-gray-50 rounded-full text-gray-400 mb-4">
                    <i data-lucide="shopping-bag" class="w-10 h-10"></i>
                </div>
                <p class="text-gray-500 font-medium">Your shopping bag is empty.</p>
                <p class="text-gray-400 text-xs mt-1">Add products from our catalog to proceed with checkout.</p>
            </div>
        `;
        if (totalDisplay) totalDisplay.innerText = '৳0';
        if (checkoutBtn) checkoutBtn.disabled = true;
        initLucideIcons();
        return;
    }

    if (checkoutBtn) checkoutBtn.disabled = false;

    let totalAmount = 0;
    let html = '<div class="divide-y divide-gray-100 space-y-3">';

    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;
        totalAmount += itemTotal;

        html += `
            <div class="py-3 flex justify-between space-x-4 items-center">
                <img src="${item.image}" alt="${item.name}" class="w-16 h-16 object-cover rounded-xl border border-gray-100">
                <div class="flex-1">
                    <p class="font-semibold text-gray-900 text-sm">${item.name}</p>
                    <p class="text-xs text-amber-700 font-mono font-medium">৳${item.price.toLocaleString()} each</p>
                    <div class="flex items-center space-x-2 mt-1">
                        <label class="text-xs text-gray-400">Qty:</label>
                        <select onchange="updateCartQuantity(${item.id}, this.value)" class="bg-gray-50 border border-gray-200 text-xs rounded-md px-1 py-0.5">
                            ${Array.from({ length: item.maxStock }, (_, i) => i + 1).map(n => 
                                `<option value="${n}" ${n === item.quantity ? 'selected' : ''}>${n}</option>`
                            ).join('')}
                        </select>
                    </div>
                </div>
                <div class="flex flex-col items-end space-y-2">
                    <span class="font-bold text-gray-900 text-sm">৳${itemTotal.toLocaleString()}</span>
                    <button onclick="removeFromCart(${item.id})" class="text-gray-400 hover:text-red-500 p-1">
                        <i data-lucide="trash-2" class="w-4 h-4"></i>
                    </button>
                </div>
            </div>
        `;
    });

    html += '</div>';
    container.innerHTML = html;

    if (totalDisplay) {
        totalDisplay.innerText = `৳${totalAmount.toLocaleString()}`;
    }

    initLucideIcons();
}

// Drawer Controls
function openCartDrawer() {
    const drawer = document.getElementById('cart-drawer');
    if (drawer) drawer.classList.remove('hidden');
}

function closeCartDrawer() {
    const drawer = document.getElementById('cart-drawer');
    if (drawer) drawer.classList.add('hidden');
}

// Payment Method Selector (CoD, bKash, Nagad)
function selectPaymentMethod(method) {
    currentPaymentMethod = method;
    const codBox = document.getElementById('payment-instructions-cod');
    const mobileBox = document.getElementById('payment-instructions-mobile');

    document.querySelectorAll('.payment-method-btn').forEach(btn => {
        btn.classList.remove('bg-black', 'text-white', 'border-black', 'bg-pink-600', 'bg-orange-600');
        btn.classList.add('bg-gray-50', 'text-gray-600', 'border-gray-200');
    });

    const activeBtn = document.getElementById(`payment-btn-${method}`);
    if (activeBtn) {
        activeBtn.classList.remove('bg-gray-50', 'text-gray-600', 'border-gray-200');
        if (method === 'cod') activeBtn.classList.add('bg-black', 'text-white', 'border-black');
        if (method === 'bkash') activeBtn.classList.add('bg-pink-600', 'text-white', 'border-pink-600');
        if (method === 'nagad') activeBtn.classList.add('bg-orange-600', 'text-white', 'border-orange-600');
    }

    if (method === 'cod') {
        if (codBox) codBox.classList.remove('hidden');
        if (mobileBox) mobileBox.classList.add('hidden');
    } else {
        if (codBox) codBox.classList.add('hidden');
        if (mobileBox) mobileBox.classList.remove('hidden');
    }
}

// Submit Order via AJAX
async function handleCheckoutFormSubmit(event) {
    event.preventDefault();

    if (cart.length === 0) {
        alert("Your cart is empty!");
        return;
    }

    const name = document.getElementById('guest_name').value.trim();
    const email = document.getElementById('guest_email').value.trim();
    const phone = document.getElementById('phone_number').value.trim();
    const address = document.getElementById('shipping_address').value.trim();
    const senderNumber = document.getElementById('sender_number')?.value.trim() || '';
    const transactionId = document.getElementById('transaction_id')?.value.trim() || '';

    const errorDiv = document.getElementById('checkout-error-msg');
    if (errorDiv) errorDiv.classList.add('hidden');

    if (currentPaymentMethod !== 'cod' && (!senderNumber || !transactionId)) {
        if (errorDiv) {
            errorDiv.innerText = "Please enter both Sender Mobile Number and Transaction ID (TrxID).";
            errorDiv.classList.remove('hidden');
        }
        return;
    }

    const payload = {
        guestName: name,
        guestEmail: email,
        phoneNumber: phone,
        shippingAddress: address,
        paymentMethod: currentPaymentMethod,
        senderNumber: senderNumber,
        transactionId: transactionId,
        items: cart.map(item => ({ productId: item.id, quantity: item.quantity }))
    };

    const submitBtn = document.getElementById('cart-checkout-submit-btn');
    const originalBtnText = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Processing Order...</span>`;
        initLucideIcons();
    }

    try {
        const response = await fetch('/api/checkout/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const res = await response.json();

        if (response.ok && res.success) {
            cart = [];
            saveCart();
            showToast(`Order placed! Tracking ID: ${res.trackingNumber}`, 'success');
            closeCartDrawer();
            setTimeout(() => {
                window.location.href = `/track/?tracking_number=${res.trackingNumber}`;
            }, 600);
        } else {
            throw new Error(res.error || 'Failed to place order.');
        }
    } catch (err) {
        showToast(err.message, 'error');
        if (errorDiv) {
            errorDiv.innerText = err.message;
            errorDiv.classList.remove('hidden');
        }
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalBtnText;
            initLucideIcons();
        }
    }
}

// ==========================================
// WISHLIST OPERATIONS
// ==========================================
function toggleWishlist(productId, name, price, image, maxStock) {
    const existingIndex = wishlist.findIndex(item => item.id === productId);
    const btn = document.getElementById(`wishlist-btn-${productId}`);

    if (existingIndex > -1) {
        wishlist.splice(existingIndex, 1);
        if (btn) {
            btn.classList.remove('bg-rose-500', 'text-white');
            btn.classList.add('bg-white/90', 'text-gray-400');
        }
    } else {
        wishlist.push({
            id: productId,
            name: name,
            price: price,
            image: image,
            maxStock: maxStock
        });
        if (btn) {
            btn.classList.remove('bg-white/90', 'text-gray-400');
            btn.classList.add('bg-rose-500', 'text-white');
        }
    }

    saveWishlist();
}

function saveWishlist() {
    localStorage.setItem('auramarket_wishlist', JSON.stringify(wishlist));
    updateWishlistUI();
}

function updateWishlistUI() {
    const countBadge = document.getElementById('wishlist-count-badge');
    if (countBadge) {
        countBadge.innerText = wishlist.length;
        countBadge.style.display = wishlist.length > 0 ? 'inline-block' : 'none';
    }

    // Update heart icons on cards
    wishlist.forEach(item => {
        const btn = document.getElementById(`wishlist-btn-${item.id}`);
        if (btn) {
            btn.classList.remove('text-gray-400');
            btn.classList.add('text-rose-600', 'fill-rose-500');
        }
    });

    renderWishlistItems();
}

function renderWishlistItems() {
    const container = document.getElementById('wishlist-items-container');
    const addAllBtn = document.getElementById('wishlist-add-all-btn');

    if (!container) return;

    if (wishlist.length === 0) {
        container.innerHTML = `
            <div class="flex flex-col items-center justify-center py-16 text-center">
                <div class="p-4 bg-rose-50 rounded-full text-rose-400 mb-4">
                    <i data-lucide="heart" class="w-10 h-10"></i>
                </div>
                <p class="text-gray-600 font-bold text-sm">Your Wishlist is Empty</p>
                <p class="text-gray-400 text-xs mt-1 max-w-xs">Click the heart icon on any product to save items for future purchases.</p>
            </div>
        `;
        if (addAllBtn) addAllBtn.disabled = true;
        initLucideIcons();
        return;
    }

    if (addAllBtn) addAllBtn.disabled = false;

    let html = '<div class="divide-y divide-gray-100 space-y-3">';
    wishlist.forEach(item => {
        html += `
            <div class="py-3 flex items-center justify-between space-x-3">
                <img src="${item.image}" alt="${item.name}" class="w-14 h-14 object-cover rounded-xl border border-gray-100">
                <div class="flex-1 min-w-0">
                    <h4 class="font-bold text-gray-900 text-xs truncate">${item.name}</h4>
                    <p class="text-xs text-amber-700 font-mono font-bold mt-0.5">৳${item.price.toLocaleString()}</p>
                    <span class="text-[10px] ${item.maxStock > 0 ? 'text-emerald-600' : 'text-red-500'} font-mono">
                        ${item.maxStock > 0 ? 'In Stock (' + item.maxStock + ')' : 'Sold Out'}
                    </span>
                </div>
                <div class="flex items-center space-x-1">
                    <button onclick="moveWishlistItemToCart(${item.id})" class="p-2 bg-black text-white hover:bg-amber-700 rounded-lg text-xs font-bold transition-all cursor-pointer" title="Move to Cart">
                        <i data-lucide="shopping-bag" class="w-3.5 h-3.5"></i>
                    </button>
                    <button onclick="removeFromWishlist(${item.id})" class="p-2 text-gray-400 hover:text-red-500 transition-colors" title="Remove">
                        <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
                    </button>
                </div>
            </div>
        `;
    });
    html += '</div>';

    container.innerHTML = html;
    initLucideIcons();
}

function removeFromWishlist(productId) {
    wishlist = wishlist.filter(item => item.id !== productId);
    const btn = document.getElementById(`wishlist-btn-${productId}`);
    if (btn) {
        btn.classList.remove('text-rose-600', 'fill-rose-500');
        btn.classList.add('text-gray-400');
    }
    saveWishlist();
}

function moveWishlistItemToCart(productId) {
    const item = wishlist.find(i => i.id === productId);
    if (item) {
        addToCart(item.id, item.name, item.price, item.image, item.maxStock);
        removeFromWishlist(productId);
    }
}

function addAllWishlistToCart() {
    wishlist.forEach(item => {
        addToCart(item.id, item.name, item.price, item.image, item.maxStock);
    });
    wishlist = [];
    saveWishlist();
    closeWishlistDrawer();
    openCartDrawer();
}

function clearWishlist() {
    wishlist = [];
    saveWishlist();
}

function openWishlistDrawer() {
    const drawer = document.getElementById('wishlist-drawer');
    if (drawer) drawer.classList.remove('hidden');
}

function closeWishlistDrawer() {
    const drawer = document.getElementById('wishlist-drawer');
    if (drawer) drawer.classList.add('hidden');
}

// ==========================================
// PRODUCT ZOOM MODAL OPERATIONS
// ==========================================
function openProductZoomModal(id, name, desc, price, image, category, maxStock) {
    const modal = document.getElementById('product-zoom-modal');
    if (!modal) return;

    document.getElementById('zoom-modal-img').src = image;
    document.getElementById('zoom-modal-title').innerText = name;
    document.getElementById('zoom-modal-desc').innerText = desc;
    document.getElementById('zoom-modal-price').innerText = `৳${price.toLocaleString()}`;
    document.getElementById('zoom-modal-category').innerText = category;
    document.getElementById('zoom-modal-id').innerText = `ID: #${id}`;

    const stockText = document.getElementById('zoom-stock-count-text');
    const stockProgress = document.getElementById('zoom-stock-progress');
    const stockBadge = document.getElementById('zoom-stock-badge');

    if (stockText) stockText.innerText = maxStock > 0 ? `${maxStock} units available` : 'Sold out';
    if (stockProgress) {
        const pct = Math.min(100, Math.max(10, (maxStock / 10) * 100));
        stockProgress.style.width = `${pct}%`;
        stockProgress.className = `h-2 rounded-full transition-all duration-500 ${maxStock <= 3 ? 'bg-red-500' : maxStock <= 5 ? 'bg-amber-500' : 'bg-emerald-500'}`;
    }

    if (stockBadge) {
        if (maxStock <= 0) {
            stockBadge.innerText = 'SOLD OUT';
            stockBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-widest bg-red-100 text-red-800';
        } else if (maxStock <= 5) {
            stockBadge.innerText = `ONLY ${maxStock} LEFT!`;
            stockBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-widest bg-amber-100 text-amber-800 animate-pulse';
        } else {
            stockBadge.innerText = 'IN STOCK';
            stockBadge.className = 'px-2.5 py-1 rounded-full text-[10px] font-mono font-extrabold uppercase tracking-widest bg-emerald-100 text-emerald-800';
        }
    }

    const addToCartBtn = document.getElementById('zoom-add-to-cart-btn');
    if (addToCartBtn) {
        addToCartBtn.onclick = () => {
            addToCart(id, name, price, image, maxStock);
            closeProductZoomModal();
        };
        addToCartBtn.disabled = maxStock <= 0;
    }

    const priceAlertTrigger = document.getElementById('zoom-price-alert-trigger-btn');
    if (priceAlertTrigger) {
        priceAlertTrigger.onclick = () => {
            closeProductZoomModal();
            openPriceAlertModal(id, name, price, image);
        };
    }

    const wishBtn = document.getElementById('zoom-wishlist-btn');
    if (wishBtn) {
        const isWishlisted = wishlist.some(item => item.id === id);
        wishBtn.className = `p-2 rounded-full border transition-all ${isWishlisted ? 'border-rose-500 bg-rose-50 text-rose-600' : 'border-gray-200 text-gray-400 hover:text-rose-600'}`;
        wishBtn.onclick = () => {
            toggleWishlist(id, name, price, image, maxStock);
            const nowWishlisted = wishlist.some(item => item.id === id);
            wishBtn.className = `p-2 rounded-full border transition-all ${nowWishlisted ? 'border-rose-500 bg-rose-50 text-rose-600' : 'border-gray-200 text-gray-400 hover:text-rose-600'}`;
        };
    }

    modal.classList.remove('hidden');

    // Load Product Reviews for modal
    currentZoomProductId = id;
    loadProductReviews(id);

    initLucideIcons();
}

let currentZoomProductId = null;

function toggleReviewForm() {
    const form = document.getElementById('zoom-review-form');
    if (form) form.classList.toggle('hidden');
}

async function loadProductReviews(productId) {
    const listDiv = document.getElementById('zoom-reviews-list');
    const scoreSpan = document.getElementById('zoom-rating-score');
    const countSpan = document.getElementById('zoom-review-count');
    if (!listDiv) return;

    listDiv.innerHTML = '<p class="text-[11px] text-gray-400 italic">Loading customer reviews...</p>';

    try {
        const response = await fetch(`/api/product/${productId}/reviews/`);
        const res = await response.json();

        if (response.ok && res.success) {
            if (scoreSpan) scoreSpan.innerText = res.averageRating;
            if (countSpan) countSpan.innerText = `(${res.totalReviews} reviews)`;

            if (res.reviews.length === 0) {
                listDiv.innerHTML = '<p class="text-[11px] text-gray-400 italic">No reviews yet. Be the first to review!</p>';
                return;
            }

            let html = '';
            res.reviews.forEach(r => {
                const stars = '★'.repeat(r.rating) + '☆'.repeat(5 - r.rating);
                html += `
                    <div class="p-2.5 bg-gray-50 border border-gray-100 rounded-xl space-y-1">
                        <div class="flex items-center justify-between">
                            <div class="flex items-center space-x-1.5">
                                <span class="font-bold text-xs text-gray-900">${r.authorName}</span>
                                ${r.isVerifiedBuyer ? '<span class="bg-emerald-100 text-emerald-800 text-[9px] font-mono font-extrabold px-1.5 py-0.2 rounded-full">✓ Verified Buyer</span>' : ''}
                            </div>
                            <span class="text-amber-500 font-mono text-[10px] font-bold">${stars}</span>
                        </div>
                        <p class="text-gray-600 text-[11px] leading-snug">${r.comment}</p>
                        <span class="text-[9px] font-mono text-gray-400 block">${r.createdAt}</span>
                    </div>
                `;
            });
            listDiv.innerHTML = html;
        } else {
            listDiv.innerHTML = '<p class="text-[11px] text-gray-400 italic">Could not load reviews.</p>';
        }
    } catch (err) {
        listDiv.innerHTML = `<p class="text-[11px] text-gray-400 italic">Reviews offline: ${err.message}</p>`;
    }
}

async function handleReviewSubmit(e) {
    e.preventDefault();
    if (!currentZoomProductId) return;

    const rating = document.getElementById('review-rating-select').value;
    const authorName = document.getElementById('review-author-name').value.trim();
    const contactInfo = document.getElementById('review-contact-info').value.trim();
    const comment = document.getElementById('review-comment-text').value.trim();
    const submitBtn = document.getElementById('review-submit-btn');

    if (!comment) return;

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerText = 'Submitting...';
    }

    try {
        const response = await fetch(`/api/product/${currentZoomProductId}/review/add/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                authorName: authorName,
                emailOrPhone: contactInfo,
                rating: rating,
                comment: comment
            })
        });

        const res = await response.json();
        if (response.ok && res.success) {
            showToast(res.message || 'Review submitted!', 'success');
            document.getElementById('zoom-review-form').reset();
            document.getElementById('zoom-review-form').classList.add('hidden');
            loadProductReviews(currentZoomProductId);
        } else {
            showToast(res.error || 'Failed to submit review.', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = 'Submit Review';
        }
    }
}

function closeProductZoomModal() {
    const modal = document.getElementById('product-zoom-modal');
    if (modal) modal.classList.add('hidden');
    resetProductImageZoom();
}

function handleProductImageZoom(e) {
    const wrapper = e.currentTarget;
    const img = wrapper.querySelector('img');
    if (!img) return;

    const rect = wrapper.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;

    img.style.transformOrigin = `${x}% ${y}%`;
    img.style.transform = 'scale(2.2)';
}

function resetProductImageZoom() {
    const img = document.getElementById('zoom-modal-img');
    if (img) {
        img.style.transformOrigin = 'center center';
        img.style.transform = 'scale(1)';
    }
}

// ==========================================
// PRICE ALERT MODAL OPERATIONS
// ==========================================
function openPriceAlertModal(productId, name, currentPrice, image) {
    const modal = document.getElementById('price-alert-modal');
    if (!modal) return;

    document.getElementById('alert-product-id').value = productId;
    document.getElementById('alert-product-img').src = image;
    document.getElementById('alert-product-name').innerText = name;
    document.getElementById('alert-product-current-price').innerText = `৳${currentPrice.toLocaleString()}`;

    // Default target price to ~10% off
    const suggestedTarget = Math.round(currentPrice * 0.9);
    document.getElementById('alert-target-price').value = suggestedTarget;

    const banner = document.getElementById('alert-msg-banner');
    if (banner) banner.classList.add('hidden');

    modal.classList.remove('hidden');
    initLucideIcons();
}

function closePriceAlertModal() {
    const modal = document.getElementById('price-alert-modal');
    if (modal) modal.classList.add('hidden');
}

async function handlePriceAlertSubmit(e) {
    e.preventDefault();

    const productId = document.getElementById('alert-product-id').value;
    const targetPrice = document.getElementById('alert-target-price').value;
    const contact = document.getElementById('alert-contact').value.trim();
    const banner = document.getElementById('alert-msg-banner');
    const submitBtn = document.getElementById('alert-submit-btn');

    if (!contact || !targetPrice) {
        if (banner) {
            banner.className = 'text-xs p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 font-medium block';
            banner.innerText = 'Please provide contact info and a target price.';
        }
        return;
    }

    if (submitBtn) submitBtn.disabled = true;

    try {
        const response = await fetch('/api/price-alert/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                productId: parseInt(productId),
                emailOrPhone: contact,
                targetPrice: parseInt(targetPrice)
            })
        });

        const res = await response.json();

        if (response.ok && res.success) {
            if (banner) {
                banner.className = 'text-xs p-3 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 font-medium block';
                banner.innerText = `✓ Price alert set! We will notify ${contact} when price drops to ৳${targetPrice}.`;
            }
            setTimeout(() => {
                closePriceAlertModal();
            }, 2000);
        } else {
            throw new Error(res.error || 'Failed to set price alert.');
        }
    } catch (err) {
        if (banner) {
            banner.className = 'text-xs p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 font-medium block';
            banner.innerText = err.message;
        }
    } finally {
        if (submitBtn) submitBtn.disabled = false;
    }
}

// ==========================================
// MANAGEMENT HUB / ADMIN CRUD OPERATIONS
// ==========================================
function openEditProductModal(id, name, desc, category, type, price, discountPrice, image, stock) {
    const modal = document.getElementById('edit-product-modal');
    if (!modal) return;

    document.getElementById('edit-p-id').value = id;
    document.getElementById('edit-p-name').value = name;
    document.getElementById('edit-p-desc').value = desc;
    document.getElementById('edit-p-category').value = category;
    document.getElementById('edit-p-type').value = type || 'Standard';
    document.getElementById('edit-p-price').value = price;
    document.getElementById('edit-p-discount-price').value = discountPrice || 0;
    document.getElementById('edit-p-image').value = image;
    document.getElementById('edit-p-stock').value = stock;

    modal.classList.remove('hidden');
    initLucideIcons();
}

async function handleEditProductSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('edit-p-id').value;
    const btn = document.getElementById('edit-p-submit-btn');

    const payload = {
        name: document.getElementById('edit-p-name').value.trim(),
        description: document.getElementById('edit-p-desc').value.trim(),
        category: document.getElementById('edit-p-category').value.trim(),
        productType: document.getElementById('edit-p-type').value.trim(),
        price: parseInt(document.getElementById('edit-p-price').value),
        discountPrice: parseInt(document.getElementById('edit-p-discount-price').value || 0),
        image: document.getElementById('edit-p-image').value.trim(),
        stock: parseInt(document.getElementById('edit-p-stock').value)
    };

    if (btn) btn.disabled = true;

    try {
        const res = await fetch(`/api/seller/product/${id}/edit/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            window.location.reload();
        } else {
            alert(data.error || 'Failed to update product');
        }
    } catch (err) {
        alert(err.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function handleAddProductSubmit(e) {
    e.preventDefault();
    const btn = document.getElementById('add-p-submit-btn');

    const payload = {
        name: document.getElementById('add-p-name').value.trim(),
        description: document.getElementById('add-p-desc').value.trim(),
        category: document.getElementById('add-p-category').value.trim(),
        productType: document.getElementById('add-p-type').value.trim(),
        price: parseInt(document.getElementById('add-p-price').value),
        discountPrice: parseInt(document.getElementById('add-p-discount-price').value || 0),
        image: document.getElementById('add-p-image').value.trim(),
        stock: parseInt(document.getElementById('add-p-stock').value)
    };

    if (btn) btn.disabled = true;

    try {
        const res = await fetch('/api/seller/product/add/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
            window.location.reload();
        } else {
            alert(data.error || 'Failed to add product');
        }
    } catch (err) {
        alert(err.message);
    } finally {
        if (btn) btn.disabled = false;
    }
}

async function deleteProduct(productId, productName) {
    if (!confirm(`Are you sure you want to delete "${productName}" from catalog?`)) {
        return;
    }

    try {
        const res = await fetch(`/api/seller/product/${productId}/delete/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (data.success) {
            const card = document.getElementById(`admin-product-card-${productId}`);
            if (card) card.remove();
            else window.location.reload();
        } else {
            alert(data.error || 'Failed to delete product.');
        }
    } catch (err) {
        alert(err.message);
    }
}

async function updateOrderStatus(orderId, newStatus) {
    try {
        const res = await fetch(`/api/seller/order/${orderId}/status/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus })
        });
        const data = await res.json();
        if (data.success) {
            console.log("Order status updated:", data.status);
        } else {
            alert(data.error || 'Failed to update order status');
        }
    } catch (err) {
        alert(err.message);
    }
}

// ==========================================
// FLOATING SUPPORT CHAT WIDGET FUNCTIONS
// ==========================================
function toggleSupportChatWindow() {
    const chatWin = document.getElementById('support-chat-window');
    if (chatWin) {
        chatWin.classList.toggle('hidden');
        initLucideIcons();
    }
}

function toggleSupportChat() {
    toggleSupportChatWindow();
}

function presetChatMsg(msg) {
    const input = document.getElementById('support-chat-message');
    if (input) {
        input.value = msg;
        input.focus();
    }
}

function resetSupportChatForm() {
    const form = document.getElementById('support-chat-form');
    const successMsg = document.getElementById('support-chat-success-msg');
    if (form) form.classList.remove('hidden');
    if (successMsg) successMsg.classList.add('hidden');
}

async function handleSupportQuerySubmit(e) {
    e.preventDefault();
    const name = document.getElementById('support-chat-name').value.trim();
    const contact = document.getElementById('support-chat-contact').value.trim();
    const message = document.getElementById('support-chat-message').value.trim();
    const submitBtn = document.getElementById('support-chat-submit-btn');
    const form = document.getElementById('support-chat-form');
    const successMsg = document.getElementById('support-chat-success-msg');

    if (!name || !contact || !message) return;

    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerText = 'Sending Query...';
    }

    try {
        const res = await fetch('/api/support/send/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, emailOrPhone: contact, message: message })
        });

        const data = await res.json();
        if (res.ok && data.success) {
            showToast('Support query sent successfully!', 'success');
            if (form) form.classList.add('hidden');
            if (successMsg) successMsg.classList.remove('hidden');
        } else {
            showToast(data.error || 'Failed to send query.', 'error');
        }
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = 'Send Query to Support';
        }
    }
}

async function toggleSupportQueryStatus(queryId) {
    try {
        const res = await fetch(`/api/seller/support/${queryId}/status/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        const data = await res.json();
        if (data.success) {
            const badge = document.getElementById(`support-query-badge-${queryId}`);
            if (badge) {
                if (data.status === 'resolved') {
                    badge.className = 'px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-100 text-emerald-800';
                    badge.innerText = 'Resolved';
                } else {
                    badge.className = 'px-2.5 py-1 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-amber-100 text-amber-800';
                    badge.innerText = 'Open / Pending';
                }
            }
            showToast(`Query marked as ${data.status}!`, 'info');
        }
    } catch (err) {
        showToast(err.message, 'error');
    }
}


