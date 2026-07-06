from django.urls import path
from . import views

urlpatterns = [
    # HTML View Routes
    path('', views.catalog_view, name='catalog'),
    path('track/', views.track_view, name='track'),
    path('track-order/', views.track_view, name='track_order'),
    path('dashboard/', views.dashboard_view, name='dashboard'),
    path('login/', views.login_register_view, name='login'),
    path('register/', views.login_register_view, name='register'),
    path('logout/', views.logout_customer_view, name='logout'),
    path('seller/', views.management_hub_view, name='seller'),
    path('management-hub/', views.management_hub_view, name='management_hub'),

    # JSON API Endpoints
    path('api/products/', views.api_products_list, name='api_products_list'),
    path('api/checkout/', views.api_checkout, name='api_checkout'),
    path('api/customer/register/', views.api_register_customer, name='api_register_customer'),
    path('api/customer/login/', views.api_login_customer, name='api_login_customer'),
    path('api/orders/track/<str:tracking_number>/', views.api_track_order, name='api_track_order'),
    path('api/seller/product/<int:product_id>/stock/', views.api_seller_update_stock, name='api_seller_update_stock'),
    path('api/seller/product/<int:product_id>/edit/', views.api_seller_edit_product, name='api_seller_edit_product'),
    path('api/seller/product/<int:product_id>/delete/', views.api_seller_delete_product, name='api_seller_delete_product'),
    path('api/seller/order/<int:order_id>/status/', views.api_seller_update_order_status, name='api_seller_update_order_status'),
    path('api/seller/product/add/', views.api_seller_add_product, name='api_seller_add_product'),
    path('api/price-alert/', views.api_price_alert, name='api_price_alert'),
    path('api/product/<int:product_id>/reviews/', views.api_product_reviews, name='api_product_reviews'),
    path('api/product/<int:product_id>/review/add/', views.api_add_review, name='api_add_review'),
    path('api/support/send/', views.api_submit_support_query, name='api_submit_support_query'),
    path('api/seller/support/<int:query_id>/status/', views.api_toggle_support_query_status, name='api_toggle_support_query_status'),
]

