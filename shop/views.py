import json
from django.shortcuts import render, get_object_or_404, redirect
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.db import transaction
from django.db.models import Sum, Q, Count, Avg
from django.contrib.auth.decorators import login_required
from django.core.mail import send_mail
from django.conf import settings
from django.contrib.auth.models import User
from django.contrib.auth import authenticate, login, logout
from .models import Product, Order, OrderItem, PriceAlert, Review, SupportQuery

def send_order_confirmation_email(order):
    """Sends an automated email confirmation to the customer upon order placement."""
    try:
        subject = f"Order Confirmation #{order.tracking_number} - AuraMarket"
        items_summary = "\n".join([
            f"- {item.quantity}x {item.product.name} @ ৳{item.price_at_purchase} = ৳{item.item_total}"
            for item in order.items.all()
        ])
        
        message = (
            f"Dear {order.guest_name},\n\n"
            f"Thank you for your order with AuraMarket!\n"
            f"Your Tracking Number: {order.tracking_number}\n"
            f"Payment Method: {order.payment_method.upper()} ({order.payment_status.upper()})\n"
            f"Shipping Address:\n{order.shipping_address}\n\n"
            f"Order Items:\n{items_summary}\n\n"
            f"Total Amount: ৳{order.total_amount}\n\n"
            f"You can live-track your shipment anytime at: https://auramarket.com/track-order/?tracking_number={order.tracking_number}\n\n"
            f"Warm regards,\nAuraMarket Team"
        )
        
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@auramarket.com')
        send_mail(subject, message, from_email, [order.guest_email], fail_silently=True)
    except Exception as e:
        print(f"Email notification error: {e}")

def send_order_shipped_email(order):
    """Sends an automated email notification when order status changes to Shipped."""
    try:
        subject = f"Your Order #{order.tracking_number} Has Been Shipped! - AuraMarket"
        message = (
            f"Dear {order.guest_name},\n\n"
            f"Great news! Your order #{order.tracking_number} has been dispatched and is on its way to your shipping address:\n"
            f"{order.shipping_address}\n\n"
            f"Live Tracking Link: https://auramarket.com/track-order/?tracking_number={order.tracking_number}\n\n"
            f"Thank you for shopping with AuraMarket!"
        )
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@auramarket.com')
        send_mail(subject, message, from_email, [order.guest_email], fail_silently=True)
    except Exception as e:
        print(f"Shipped email notification error: {e}")

def catalog_view(request):
    q = request.GET.get('q', '').strip()
    category = request.GET.get('category', None)
    product_type = request.GET.get('type', None) or request.GET.get('product_type', None)
    sort_by = request.GET.get('sort', 'default')
    lang = request.GET.get('lang', 'bn')

    products = Product.objects.all()

    # Search filter by name or description
    if q:
        products = products.filter(
            Q(name__icontains=q) |
            Q(description__icontains=q)
        )

    # Category filter
    if category == 'low_stock':
        products = products.filter(stock__gt=0, stock__lte=5)
    elif category and category != 'All':
        products = products.filter(category__iexact=category)

    # Type filter
    if product_type and product_type != 'All':
        products = products.filter(product_type__iexact=product_type)

    # Price & Default sorting
    if sort_by == 'price_asc':
        products = products.order_by('price')
    elif sort_by == 'price_desc':
        products = products.order_by('-price')
    elif sort_by == 'discount':
        products = products.order_by('-discount_price', '-created_at')
    else:
        # Default sorting (newest first)
        products = products.order_by('-created_at')

    categories = sorted(list(set(cat.strip() for cat in Product.objects.order_by().values_list('category', flat=True) if cat and cat.strip())))
    types = sorted(list(set(t.strip() for t in Product.objects.order_by().values_list('product_type', flat=True) if t and t.strip())))

    context = {
        'products': products,
        'categories': categories,
        'types': types,
        'selected_category': category or 'All',
        'selected_type': product_type or 'All',
        'selected_sort': sort_by,
        'search_query': q,
        'language': lang,
    }
    return render(request, 'shop/catalog.html', context)


def track_view(request):
    tracking_num = request.GET.get('tracking_number', '').strip()
    lang = request.GET.get('lang', 'bn')
    order = None
    error = None

    if tracking_num:
        try:
            order = Order.objects.prefetch_related('items__product').get(tracking_number__iexact=tracking_num)
        except Order.DoesNotExist:
            error = f"Order with tracking number '{tracking_num}' was not found. Please double check your ID."

    context = {
        'tracking_number': tracking_num,
        'order': order,
        'error': error,
        'language': lang,
    }
    return render(request, 'shop/track.html', context)


def dashboard_view(request):
    """User Profile & Order History Dashboard - Restricted to logged-in customers."""
    lang = request.GET.get('lang', 'bn')
    if not request.user.is_authenticated:
        return redirect('login')

    orders = Order.objects.filter(
        Q(user=request.user) | Q(guest_email__iexact=request.user.email)
    ).prefetch_related('items__product').distinct()
    
    total_spent = orders.filter(payment_status='paid').aggregate(total=Sum('total_amount'))['total'] or 0
    pending_count = orders.filter(status__in=['pending', 'processing', 'shipped']).count()

    context = {
        'orders': orders,
        'total_spent': total_spent,
        'pending_count': pending_count,
        'total_orders': len(orders),
        'language': lang,
    }
    return render(request, 'shop/dashboard.html', context)


def management_hub_view(request):
    lang = request.GET.get('lang', 'en')
    order_query = request.GET.get('order_q', '').strip()
    order_status_filter = request.GET.get('order_status', 'all')

    # Calculate statistics & Analytics
    total_sales = Order.objects.filter(payment_status='paid').aggregate(total=Sum('total_amount'))['total'] or 0
    total_orders = Order.objects.count()
    avg_order_value = int(total_sales / total_orders) if total_orders > 0 else 0
    pending_orders = Order.objects.filter(status__in=['pending', 'processing']).count()
    completed_orders = Order.objects.filter(status='delivered').count()
    low_stock_count = Product.objects.filter(stock__lte=5, stock__gt=0).count()

    # Top Selling Products Analytics
    top_selling = OrderItem.objects.values(
        'product__id', 'product__name', 'product__price', 'product__image', 'product__category', 'product__stock'
    ).annotate(
        total_qty=Sum('quantity'),
        total_revenue=Sum('price_at_purchase')
    ).order_by('-total_qty')[:5]

    products = Product.objects.all()
    orders = Order.objects.prefetch_related('items__product').all()

    if order_query:
        orders = orders.filter(
            Q(tracking_number__icontains=order_query) |
            Q(guest_name__icontains=order_query) |
            Q(phone_number__icontains=order_query) |
            Q(guest_email__icontains=order_query)
        )

    if order_status_filter and order_status_filter != 'all':
        orders = orders.filter(status=order_status_filter)

    categories = sorted(list(set(cat.strip() for cat in Product.objects.order_by().values_list('category', flat=True) if cat and cat.strip())))
    support_queries = SupportQuery.objects.all()
    open_support_count = support_queries.filter(status='open').count()
    customers = User.objects.annotate(
        order_count=Count('orders'),
        total_spent=Sum('orders__total_amount', filter=Q(orders__payment_status='paid'))
    ).order_by('-date_joined')
    total_customers = customers.count()

    context = {
        'stats': {
            'total_sales': total_sales,
            'total_orders': total_orders,
            'avg_order_value': avg_order_value,
            'pending_orders': pending_orders,
            'completed_orders': completed_orders,
            'low_stock_count': low_stock_count,
            'open_support_count': open_support_count,
            'total_customers': total_customers,
        },
        'top_selling': top_selling,
        'products': products,
        'orders': orders,
        'support_queries': support_queries,
        'customers': customers,
        'categories': categories,
        'order_query': order_query,
        'order_status_filter': order_status_filter,
        'language': lang,
    }
    return render(request, 'shop/management_hub.html', context)


def seller_view(request):
    return management_hub_view(request)


# ==========================================
# JSON API ENDPOINTS (FOR AJAX / CART / MANAGEMENT)
# ==========================================

def api_products_list(request):
    category = request.GET.get('category')
    q = request.GET.get('q', '').strip()
    products = Product.objects.all()

    if q:
        products = products.filter(Q(name__icontains=q) | Q(description__icontains=q))

    if category and category != 'All':
        products = products.filter(category__iexact=category)

    data = [
        {
            'id': p.id,
            'name': p.name,
            'description': p.description,
            'price': p.price,
            'discountPrice': p.discount_price,
            'effectivePrice': p.effective_price,
            'category': p.category,
            'productType': p.product_type,
            'image': p.image,
            'stock': p.stock,
            'averageRating': p.average_rating,
            'totalReviews': p.total_reviews,
        }
        for p in products
    ]
    return JsonResponse({'success': True, 'data': data})


@csrf_exempt
def api_checkout(request):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        guest_name = body.get('guestName')
        guest_email = body.get('guestEmail')
        phone_number = body.get('phoneNumber')
        shipping_address = body.get('shippingAddress')
        payment_method = body.get('paymentMethod', 'cod')
        sender_number = body.get('senderNumber', '')
        transaction_id = body.get('transactionId', '')
        items = body.get('items', [])

        if not guest_name or not guest_email or not phone_number or not shipping_address:
            return JsonResponse({'success': False, 'error': 'Name, email, phone number, and delivery address are required.'}, status=400)

        if not items:
            return JsonResponse({'success': False, 'error': 'Your cart is empty.'}, status=400)

        with transaction.atomic():
            total_amount = 0
            order_items_to_create = []

            for item in items:
                product_id = item.get('productId')
                quantity = int(item.get('quantity', 1))

                product = Product.objects.select_for_update().get(id=product_id)

                if product.stock < quantity:
                    return JsonResponse({
                        'success': False,
                        'error': f"Insufficient stock for '{product.name}'. Only {product.stock} left in stock."
                    }, status=400)

                # Deduct stock
                product.stock -= quantity
                product.save()

                item_price = product.effective_price
                total_amount += item_price * quantity
                order_items_to_create.append({
                    'product': product,
                    'quantity': quantity,
                    'price_at_purchase': item_price
                })

            payment_status = 'unpaid' if payment_method == 'cod' else 'paid'
            payment_details = f"COD" if payment_method == 'cod' else f"{payment_method.upper()} Sender: {sender_number}, TrxID: {transaction_id}"

            new_order = Order.objects.create(
                user=request.user if request.user.is_authenticated else None,
                guest_name=guest_name,
                guest_email=guest_email,
                phone_number=phone_number,
                shipping_address=shipping_address,
                payment_method=payment_method,
                payment_status=payment_status,
                payment_details=payment_details,
                status='pending',
                total_amount=total_amount
            )

            for oi in order_items_to_create:
                OrderItem.objects.create(
                    order=new_order,
                    product=oi['product'],
                    quantity=oi['quantity'],
                    price_at_purchase=oi['price_at_purchase']
                )

            # Send Email Confirmation
            send_order_confirmation_email(new_order)

            return JsonResponse({
                'success': True,
                'message': 'Order placed successfully',
                'trackingNumber': new_order.tracking_number,
                'totalAmount': new_order.total_amount,
            }, status=201)

    except Product.DoesNotExist:
        return JsonResponse({'success': False, 'error': 'Product not found.'}, status=404)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


def api_track_order(request, tracking_number):
    try:
        order = Order.objects.prefetch_related('items__product').get(tracking_number__iexact=tracking_number.strip())
        items_data = [
            {
                'id': item.id,
                'quantity': item.quantity,
                'priceAtPurchase': item.price_at_purchase,
                'product': {
                    'id': item.product.id,
                    'name': item.product.name,
                    'image': item.product.image,
                }
            }
            for item in order.items.all()
        ]

        return JsonResponse({
            'success': True,
            'data': {
                'id': order.id,
                'trackingNumber': order.tracking_number,
                'guestName': order.guest_name,
                'guestEmail': order.guest_email,
                'phoneNumber': order.phone_number,
                'shippingAddress': order.shipping_address,
                'paymentMethod': order.payment_method,
                'paymentStatus': order.payment_status,
                'paymentDetails': order.payment_details,
                'status': order.status,
                'totalAmount': order.total_amount,
                'createdAt': order.created_at.isoformat(),
                'items': items_data
            }
        })
    except Order.DoesNotExist:
        return JsonResponse({'success': False, 'error': 'Order not found with that tracking number.'}, status=404)


@csrf_exempt
def api_seller_update_stock(request, product_id):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        stock = int(body.get('stock', 0))
        product = get_object_or_404(Product, id=product_id)
        product.stock = max(0, stock)
        product.save()
        return JsonResponse({'success': True, 'stock': product.stock})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_seller_add_product(request):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        product = Product.objects.create(
            name=body.get('name') or body.get('title'),
            description=body.get('description', ''),
            price=int(body.get('price', 0)),
            discount_price=int(body.get('discountPrice', body.get('discount_price', 0))),
            category=body.get('category', 'General'),
            product_type=body.get('productType', body.get('product_type', 'Standard')),
            image=body.get('image') or "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&q=80&w=600",
            stock=int(body.get('stock', 10))
        )
        return JsonResponse({'success': True, 'productId': product.id}, status=201)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_seller_edit_product(request, product_id):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        product = get_object_or_404(Product, id=product_id)

        if 'name' in body or 'title' in body:
            product.name = body.get('name') or body.get('title')
        if 'description' in body:
            product.description = body.get('description')
        if 'price' in body:
            product.price = int(body.get('price', 0))
        if 'discountPrice' in body or 'discount_price' in body:
            product.discount_price = int(body.get('discountPrice', body.get('discount_price', 0)))
        if 'category' in body:
            product.category = body.get('category')
        if 'productType' in body or 'product_type' in body:
            product.product_type = body.get('productType', body.get('product_type', 'Standard'))
        if 'image' in body and body.get('image'):
            product.image = body.get('image')
        if 'stock' in body:
            product.stock = int(body.get('stock', 0))

        product.save()
        return JsonResponse({'success': True, 'productId': product.id})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_seller_delete_product(request, product_id):
    if request.method not in ['POST', 'DELETE']:
        return JsonResponse({'success': False, 'error': 'POST/DELETE required'}, status=405)

    try:
        product = get_object_or_404(Product, id=product_id)
        product.delete()
        return JsonResponse({'success': True, 'message': 'Product deleted successfully'})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_seller_update_order_status(request, order_id):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        new_status = body.get('status')
        order = get_object_or_404(Order, id=order_id)
        if new_status in dict(Order.STATUS_CHOICES):
            old_status = order.status
            order.status = new_status
            if new_status == 'delivered' and order.payment_method == 'cod':
                order.payment_status = 'paid'
            order.save()

            if new_status == 'shipped' and old_status != 'shipped':
                send_order_shipped_email(order)

            return JsonResponse({'success': True, 'status': order.status, 'paymentStatus': order.payment_status})
        return JsonResponse({'success': False, 'error': 'Invalid status choice'}, status=400)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


def api_product_reviews(request, product_id):
    """Fetch product reviews and average rating."""
    try:
        product = get_object_or_404(Product, id=product_id)
        reviews = product.reviews.all()
        data = [
            {
                'id': r.id,
                'authorName': r.author_name,
                'rating': r.rating,
                'comment': r.comment,
                'isVerifiedBuyer': r.is_verified_buyer,
                'createdAt': r.created_at.strftime('%b %d, %Y')
            }
            for r in reviews
        ]
        return JsonResponse({
            'success': True,
            'averageRating': product.average_rating,
            'totalReviews': product.total_reviews,
            'reviews': data
        })
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_add_review(request, product_id):
    """Add a product review."""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        product = get_object_or_404(Product, id=product_id)
        author_name = body.get('authorName', 'Verified Buyer').strip()
        rating = int(body.get('rating', 5))
        comment = body.get('comment', '').strip()
        email_or_phone = body.get('emailOrPhone', '').strip()

        if not comment or rating < 1 or rating > 5:
            return JsonResponse({'success': False, 'error': 'Please provide a valid rating (1-5) and comment.'}, status=400)

        # Check if verified buyer
        is_verified = False
        if request.user.is_authenticated:
            is_verified = Order.objects.filter(user=request.user, items__product=product).exists()
        if not is_verified and email_or_phone:
            is_verified = Order.objects.filter(
                items__product=product
            ).filter(
                Q(guest_email__iexact=email_or_phone) | Q(phone_number__icontains=email_or_phone)
            ).exists()

        review = Review.objects.create(
            product=product,
            user=request.user if request.user.is_authenticated else None,
            author_name=author_name or "Verified Buyer",
            rating=rating,
            comment=comment,
            is_verified_buyer=is_verified
        )

        return JsonResponse({
            'success': True,
            'message': 'Review submitted successfully!',
            'review': {
                'id': review.id,
                'authorName': review.author_name,
                'rating': review.rating,
                'comment': review.comment,
                'isVerifiedBuyer': review.is_verified_buyer,
                'createdAt': review.created_at.strftime('%b %d, %Y')
            },
            'newAverageRating': product.average_rating,
            'newTotalReviews': product.total_reviews
        }, status=201)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_price_alert(request):
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        product_id = body.get('productId')
        email_or_phone = body.get('emailOrPhone', '').strip()
        target_price = int(body.get('targetPrice', 0))

        if not product_id or not email_or_phone or target_price <= 0:
            return JsonResponse({'success': False, 'error': 'Product ID, contact detail, and valid target price are required.'}, status=400)

        product = get_object_or_404(Product, id=product_id)
        alert = PriceAlert.objects.create(
            product=product,
            email_or_phone=email_or_phone,
            target_price=target_price
        )

        return JsonResponse({
            'success': True,
            'message': f"Price alert created for {product.name} at ৳{target_price}!",
            'alertId': alert.id
        }, status=201)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_submit_support_query(request):
    """API endpoint for floating support chat widget."""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        name = body.get('name', '').strip()
        email_or_phone = body.get('emailOrPhone', '').strip()
        message = body.get('message', '').strip()

        if not name or not email_or_phone or not message:
            return JsonResponse({'success': False, 'error': 'Please fill in your name, contact email/phone, and support query message.'}, status=400)

        query = SupportQuery.objects.create(
            name=name,
            email_or_phone=email_or_phone,
            message=message,
            status='open'
        )

        return JsonResponse({
            'success': True,
            'message': 'Your support query has been submitted! Our team will get back to you shortly.',
            'queryId': query.id
        }, status=201)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_toggle_support_query_status(request, query_id):
    """Toggle support query status between open and resolved in management hub."""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        query = get_object_or_404(SupportQuery, id=query_id)
        query.status = 'resolved' if query.status == 'open' else 'open'
        query.save()
        return JsonResponse({'success': True, 'status': query.status})
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


def login_register_view(request):
    """Render customer login and registration portal page."""
    lang = request.GET.get('lang', 'bn')
    if request.user.is_authenticated:
        return redirect('dashboard')
    return render(request, 'shop/login_register.html', {'language': lang})


@csrf_exempt
def api_register_customer(request):
    """Register a new customer account."""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        full_name = body.get('fullName', '').strip()
        username = body.get('username', '').strip()
        email = body.get('email', '').strip().lower()
        password = body.get('password', '').strip()

        if not username or not email or not password:
            return JsonResponse({'success': False, 'error': 'Username, email, and password are required.'}, status=400)

        if User.objects.filter(username=username).exists():
            return JsonResponse({'success': False, 'error': 'Username is already taken.'}, status=400)

        if User.objects.filter(email=email).exists():
            return JsonResponse({'success': False, 'error': 'An account with this email already exists.'}, status=400)

        first_name = full_name.split()[0] if full_name else username
        last_name = " ".join(full_name.split()[1:]) if full_name and len(full_name.split()) > 1 else ""

        user = User.objects.create_user(
            username=username,
            email=email,
            password=password,
            first_name=first_name,
            last_name=last_name
        )

        login(request, user)

        return JsonResponse({
            'success': True,
            'message': f'Welcome to AuraMarket, {user.first_name}! Your customer account is now active.',
            'username': user.username,
            'redirectUrl': '/dashboard/'
        }, status=201)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


@csrf_exempt
def api_login_customer(request):
    """Login an existing customer."""
    if request.method != 'POST':
        return JsonResponse({'success': False, 'error': 'POST method required'}, status=405)

    try:
        body = json.loads(request.body.decode('utf-8'))
        username = body.get('username', '').strip()
        password = body.get('password', '').strip()

        if not username or not password:
            return JsonResponse({'success': False, 'error': 'Username and password are required.'}, status=400)

        user = authenticate(request, username=username, password=password)
        if user is None:
            # Check if username passed was actually an email
            try:
                user_obj = User.objects.get(email=username)
                user = authenticate(request, username=user_obj.username, password=password)
            except User.DoesNotExist:
                pass

        if user is not None:
            login(request, user)
            return JsonResponse({
                'success': True,
                'message': f'Welcome back, {user.first_name or user.username}!',
                'username': user.username,
                'redirectUrl': '/dashboard/'
            })
        else:
            return JsonResponse({'success': False, 'error': 'Invalid username/email or password.'}, status=400)
    except Exception as e:
        return JsonResponse({'success': False, 'error': str(e)}, status=500)


def logout_customer_view(request):
    """Logout customer."""
    logout(request)
    return redirect('catalog')



